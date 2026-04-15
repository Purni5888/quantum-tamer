// Quantum Circuit Optimizer Engine

export type GateType = 'H' | 'X' | 'Y' | 'Z' | 'S' | 'T' | 'CNOT' | 'CZ' | 'SWAP' | 'Rz' | 'Rx' | 'Ry' | 'Toffoli';

export interface Gate {
  id: string;
  type: GateType;
  qubits: number[];
  params?: number[];
  depth: number;
}

export interface Circuit {
  numQubits: number;
  gates: Gate[];
  depth: number;
}

export interface OptimizationResult {
  original: Circuit;
  optimized: Circuit;
  passes: OptimizationPass[];
  stats: OptimizationStats;
}

export interface OptimizationPass {
  name: string;
  gatesRemoved: number;
  depthReduction: number;
}

export interface OptimizationStats {
  originalGateCount: number;
  optimizedGateCount: number;
  originalDepth: number;
  optimizedDepth: number;
  gateReduction: number;
  depthReduction: number;
  timeMs: number;
}

export interface OptimizationOptions {
  gateCancellation: boolean;
  gateMerging: boolean;
  qubitRemapping: boolean;
}

let gateIdCounter = 0;
function nextId() { return `g${gateIdCounter++}`; }

function computeDepth(gates: Gate[], numQubits: number): number {
  const qubitTime = new Array(numQubits).fill(0);
  for (const gate of gates) {
    const maxTime = Math.max(...gate.qubits.map(q => qubitTime[q]));
    gate.depth = maxTime;
    for (const q of gate.qubits) {
      qubitTime[q] = maxTime + 1;
    }
  }
  return Math.max(...qubitTime, 0);
}

// Gate cancellation: adjacent inverse gates cancel (H·H, X·X, Y·Y, Z·Z, S·S†≈removed, CNOT·CNOT)
function cancelGates(gates: Gate[]): { gates: Gate[]; removed: number } {
  const result: Gate[] = [];
  let removed = 0;
  const selfInverse: GateType[] = ['H', 'X', 'Y', 'Z', 'CNOT', 'CZ', 'SWAP'];

  for (let i = 0; i < gates.length; i++) {
    if (i + 1 < gates.length) {
      const a = gates[i], b = gates[i + 1];
      if (selfInverse.includes(a.type) && a.type === b.type &&
          a.qubits.length === b.qubits.length &&
          a.qubits.every((q, idx) => q === b.qubits[idx])) {
        removed += 2;
        i++; // skip both
        continue;
      }
    }
    result.push(gates[i]);
  }
  return { gates: result, removed };
}

// Gate merging: merge consecutive rotations on same qubit
function mergeGates(gates: Gate[]): { gates: Gate[]; removed: number } {
  const result: Gate[] = [];
  let removed = 0;
  const rotations: GateType[] = ['Rz', 'Rx', 'Ry'];

  for (let i = 0; i < gates.length; i++) {
    if (i + 1 < gates.length) {
      const a = gates[i], b = gates[i + 1];
      if (rotations.includes(a.type) && a.type === b.type &&
          a.qubits[0] === b.qubits[0] && a.params && b.params) {
        const merged = { ...a, id: nextId(), params: [(a.params[0] + b.params[0]) % (2 * Math.PI)] };
        result.push(merged);
        removed++;
        i++;
        continue;
      }
    }
    result.push(gates[i]);
  }
  return { gates: result, removed };
}

// Qubit remapping: reorder qubits to reduce depth by placing heavily-interacting qubits adjacently
function remapQubits(gates: Gate[], numQubits: number): { gates: Gate[]; depthReduction: number; mapping: number[] } {
  // Count interactions per qubit pair
  const interactions = new Map<string, number>();
  for (const gate of gates) {
    if (gate.qubits.length === 2) {
      const key = `${Math.min(...gate.qubits)}-${Math.max(...gate.qubits)}`;
      interactions.set(key, (interactions.get(key) || 0) + 1);
    }
  }

  // Greedy qubit ordering
  const mapping = new Array(numQubits).fill(-1);
  const used = new Set<number>();
  
  // Find most active qubit
  const activity = new Array(numQubits).fill(0);
  for (const gate of gates) {
    for (const q of gate.qubits) activity[q]++;
  }
  
  let mostActive = 0;
  for (let i = 1; i < numQubits; i++) {
    if (activity[i] > activity[mostActive]) mostActive = i;
  }
  
  mapping[mostActive] = 0;
  used.add(mostActive);
  
  for (let pos = 1; pos < numQubits; pos++) {
    let bestQubit = -1, bestScore = -1;
    for (let q = 0; q < numQubits; q++) {
      if (used.has(q)) continue;
      let score = 0;
      for (const uq of used) {
        const key = `${Math.min(q, uq)}-${Math.max(q, uq)}`;
        score += interactions.get(key) || 0;
      }
      if (score > bestScore || bestQubit === -1) {
        bestScore = score;
        bestQubit = q;
      }
    }
    mapping[bestQubit] = pos;
    used.add(bestQubit);
  }

  const remapped = gates.map(g => ({
    ...g,
    id: nextId(),
    qubits: g.qubits.map(q => mapping[q]),
  }));

  const oldDepth = computeDepth([...gates.map(g => ({...g}))], numQubits);
  const newDepth = computeDepth(remapped, numQubits);

  return { gates: remapped, depthReduction: Math.max(0, oldDepth - newDepth), mapping };
}

export function optimizeCircuit(circuit: Circuit, options: OptimizationOptions): OptimizationResult {
  const start = performance.now();
  gateIdCounter = 1000;
  
  let currentGates = circuit.gates.map(g => ({ ...g }));
  const passes: OptimizationPass[] = [];

  if (options.gateCancellation) {
    // Run multiple passes
    for (let iter = 0; iter < 3; iter++) {
      const { gates, removed } = cancelGates(currentGates);
      if (removed === 0) break;
      const oldDepth = computeDepth(currentGates.map(g => ({...g})), circuit.numQubits);
      const newDepth = computeDepth(gates.map(g => ({...g})), circuit.numQubits);
      if (iter === 0) {
        passes.push({
          name: 'Gate Cancellation',
          gatesRemoved: removed,
          depthReduction: Math.max(0, oldDepth - newDepth),
        });
      } else {
        passes[passes.length - 1].gatesRemoved += removed;
        passes[passes.length - 1].depthReduction += Math.max(0, oldDepth - newDepth);
      }
      currentGates = gates;
    }
  }

  if (options.gateMerging) {
    const oldDepth = computeDepth(currentGates.map(g => ({...g})), circuit.numQubits);
    const { gates, removed } = mergeGates(currentGates);
    const newDepth = computeDepth(gates.map(g => ({...g})), circuit.numQubits);
    passes.push({
      name: 'Gate Merging',
      gatesRemoved: removed,
      depthReduction: Math.max(0, oldDepth - newDepth),
    });
    currentGates = gates;
  }

  if (options.qubitRemapping && circuit.numQubits > 2) {
    const { gates, depthReduction } = remapQubits(currentGates, circuit.numQubits);
    passes.push({
      name: 'Qubit Remapping',
      gatesRemoved: 0,
      depthReduction,
    });
    currentGates = gates;
  }

  const optimizedDepth = computeDepth(currentGates, circuit.numQubits);

  const optimized: Circuit = {
    numQubits: circuit.numQubits,
    gates: currentGates,
    depth: optimizedDepth,
  };

  return {
    original: circuit,
    optimized,
    passes,
    stats: {
      originalGateCount: circuit.gates.length,
      optimizedGateCount: currentGates.length,
      originalDepth: circuit.depth,
      optimizedDepth,
      gateReduction: circuit.gates.length > 0 ? ((circuit.gates.length - currentGates.length) / circuit.gates.length) * 100 : 0,
      depthReduction: circuit.depth > 0 ? ((circuit.depth - optimizedDepth) / circuit.depth) * 100 : 0,
      timeMs: performance.now() - start,
    },
  };
}

// Generate example circuits
export function generateExampleCircuit(name: string): Circuit {
  gateIdCounter = 0;
  let gates: Gate[] = [];
  let numQubits = 4;

  switch (name) {
    case 'bell-state':
      numQubits = 2;
      gates = [
        { id: nextId(), type: 'H', qubits: [0], depth: 0 },
        { id: nextId(), type: 'CNOT', qubits: [0, 1], depth: 0 },
      ];
      break;
    case 'ghz-state':
      numQubits = 4;
      gates = [
        { id: nextId(), type: 'H', qubits: [0], depth: 0 },
        { id: nextId(), type: 'CNOT', qubits: [0, 1], depth: 0 },
        { id: nextId(), type: 'CNOT', qubits: [1, 2], depth: 0 },
        { id: nextId(), type: 'CNOT', qubits: [2, 3], depth: 0 },
      ];
      break;
    case 'redundant':
      numQubits = 3;
      gates = [
        { id: nextId(), type: 'H', qubits: [0], depth: 0 },
        { id: nextId(), type: 'H', qubits: [0], depth: 0 },
        { id: nextId(), type: 'X', qubits: [1], depth: 0 },
        { id: nextId(), type: 'CNOT', qubits: [0, 1], depth: 0 },
        { id: nextId(), type: 'CNOT', qubits: [0, 1], depth: 0 },
        { id: nextId(), type: 'Z', qubits: [2], depth: 0 },
        { id: nextId(), type: 'Z', qubits: [2], depth: 0 },
        { id: nextId(), type: 'H', qubits: [1], depth: 0 },
        { id: nextId(), type: 'X', qubits: [1], depth: 0 },
        { id: nextId(), type: 'X', qubits: [1], depth: 0 },
        { id: nextId(), type: 'Rz', qubits: [0], params: [0.5], depth: 0 },
        { id: nextId(), type: 'Rz', qubits: [0], params: [0.3], depth: 0 },
      ];
      break;
    case 'qft-4':
      numQubits = 4;
      gates = [
        { id: nextId(), type: 'H', qubits: [0], depth: 0 },
        { id: nextId(), type: 'Rz', qubits: [0], params: [Math.PI / 4], depth: 0 },
        { id: nextId(), type: 'CNOT', qubits: [1, 0], depth: 0 },
        { id: nextId(), type: 'Rz', qubits: [0], params: [Math.PI / 8], depth: 0 },
        { id: nextId(), type: 'CNOT', qubits: [2, 0], depth: 0 },
        { id: nextId(), type: 'Rz', qubits: [0], params: [Math.PI / 16], depth: 0 },
        { id: nextId(), type: 'CNOT', qubits: [3, 0], depth: 0 },
        { id: nextId(), type: 'H', qubits: [1], depth: 0 },
        { id: nextId(), type: 'Rz', qubits: [1], params: [Math.PI / 4], depth: 0 },
        { id: nextId(), type: 'CNOT', qubits: [2, 1], depth: 0 },
        { id: nextId(), type: 'Rz', qubits: [1], params: [Math.PI / 8], depth: 0 },
        { id: nextId(), type: 'CNOT', qubits: [3, 1], depth: 0 },
        { id: nextId(), type: 'H', qubits: [2], depth: 0 },
        { id: nextId(), type: 'Rz', qubits: [2], params: [Math.PI / 4], depth: 0 },
        { id: nextId(), type: 'CNOT', qubits: [3, 2], depth: 0 },
        { id: nextId(), type: 'H', qubits: [3], depth: 0 },
        { id: nextId(), type: 'SWAP', qubits: [0, 3], depth: 0 },
        { id: nextId(), type: 'SWAP', qubits: [1, 2], depth: 0 },
      ];
      break;
    case 'random':
    default:
      numQubits = 5;
      const gateTypes: GateType[] = ['H', 'X', 'Y', 'Z', 'S', 'T', 'CNOT', 'Rz', 'Rx'];
      for (let i = 0; i < 20; i++) {
        const type = gateTypes[Math.floor(Math.random() * gateTypes.length)];
        const q1 = Math.floor(Math.random() * numQubits);
        if (type === 'CNOT') {
          let q2 = Math.floor(Math.random() * numQubits);
          while (q2 === q1) q2 = Math.floor(Math.random() * numQubits);
          gates.push({ id: nextId(), type, qubits: [q1, q2], depth: 0 });
        } else if (['Rz', 'Rx', 'Ry'].includes(type)) {
          gates.push({ id: nextId(), type, qubits: [q1], params: [Math.random() * Math.PI * 2], depth: 0 });
        } else {
          gates.push({ id: nextId(), type, qubits: [q1], depth: 0 });
        }
      }
      // Add some redundancy
      const rIdx = Math.floor(gates.length / 2);
      gates.splice(rIdx, 0, { ...gates[rIdx], id: nextId() });
      gates.splice(rIdx + 5, 0, { id: nextId(), type: 'H', qubits: [0], depth: 0 }, { id: nextId(), type: 'H', qubits: [0], depth: 0 });
      break;
  }

  const depth = computeDepth(gates, numQubits);
  return { numQubits, gates, depth };
}

/**
 * Parse a simple text format into a Circuit.
 * Format: first line is number of qubits, then one gate per line.
 * Gate format: TYPE qubit[,qubit,...] [param,...]
 * Examples:
 *   3
 *   H 0
 *   CNOT 0,1
 *   Rz 2 3.14
 *   SWAP 0,2
 *   Toffoli 0,1,2
 */
export function parseCircuitString(input: string): Circuit {
  const lines = input.trim().split('\n').map(l => l.trim()).filter(l => l.length > 0 && !l.startsWith('#'));
  if (lines.length === 0) throw new Error('Empty input');

  const numQubits = parseInt(lines[0], 10);
  if (isNaN(numQubits) || numQubits < 1 || numQubits > 20) {
    throw new Error('First line must be the number of qubits (1-20)');
  }

  const validGates: GateType[] = ['H','X','Y','Z','S','T','CNOT','CZ','SWAP','Rz','Rx','Ry','Toffoli'];
  const gates: Gate[] = [];

  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(/\s+/);
    const type = parts[0] as GateType;
    if (!validGates.includes(type)) {
      throw new Error(`Line ${i + 1}: Unknown gate "${parts[0]}". Valid: ${validGates.join(', ')}`);
    }
    if (!parts[1]) {
      throw new Error(`Line ${i + 1}: Missing qubit(s) for gate ${type}`);
    }
    const qubits = parts[1].split(',').map(Number);
    if (qubits.some(q => isNaN(q) || q < 0 || q >= numQubits)) {
      throw new Error(`Line ${i + 1}: Invalid qubit index. Must be 0-${numQubits - 1}`);
    }
    const params = parts[2] ? parts[2].split(',').map(Number) : undefined;
    gates.push({ id: nextId(), type, qubits, params, depth: 0 });
  }

  if (gates.length === 0) throw new Error('No gates defined');

  const depth = computeDepth(gates, numQubits);
  return { numQubits, gates, depth };
}
