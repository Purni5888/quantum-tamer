import { motion } from "framer-motion";
import type { Circuit, Gate } from "@/lib/quantum-optimizer";

const GATE_COLORS: Record<string, string> = {
  H: 'hsl(185 100% 50%)',
  X: 'hsl(0 70% 55%)',
  Y: 'hsl(40 90% 55%)',
  Z: 'hsl(280 80% 60%)',
  S: 'hsl(150 80% 45%)',
  T: 'hsl(200 80% 55%)',
  CNOT: 'hsl(185 100% 50%)',
  CZ: 'hsl(280 80% 60%)',
  SWAP: 'hsl(40 90% 55%)',
  Rz: 'hsl(210 80% 55%)',
  Rx: 'hsl(320 70% 55%)',
  Ry: 'hsl(100 70% 45%)',
  Toffoli: 'hsl(30 90% 55%)',
};

const QUBIT_ROW_HEIGHT = 48;
const GATE_WIDTH = 44;
const GATE_GAP = 8;
const LEFT_MARGIN = 60;
const TOP_MARGIN = 20;

export default function CircuitDiagram({ circuit, label }: { circuit: Circuit; label: string }) {
  const maxDepth = Math.max(circuit.depth, 1);
  const svgWidth = LEFT_MARGIN + maxDepth * (GATE_WIDTH + GATE_GAP) + 40;
  const svgHeight = TOP_MARGIN + circuit.numQubits * QUBIT_ROW_HEIGHT + 20;

  const qubitY = (q: number) => TOP_MARGIN + q * QUBIT_ROW_HEIGHT + QUBIT_ROW_HEIGHT / 2;
  const gateX = (d: number) => LEFT_MARGIN + d * (GATE_WIDTH + GATE_GAP) + GATE_WIDTH / 2;

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-mono text-muted-foreground uppercase tracking-wider">{label}</h3>
      <div className="overflow-x-auto rounded-lg border border-border bg-card/50 p-3">
        <svg width={svgWidth} height={svgHeight} className="min-w-full">
          {/* Qubit wires */}
          {Array.from({ length: circuit.numQubits }, (_, i) => (
            <g key={`wire-${i}`}>
              <line
                x1={LEFT_MARGIN - 20}
                y1={qubitY(i)}
                x2={svgWidth - 10}
                y2={qubitY(i)}
                stroke="hsl(220 15% 22%)"
                strokeWidth={1}
              />
              <text
                x={12}
                y={qubitY(i) + 4}
                fill="hsl(185 100% 50%)"
                fontSize={12}
                fontFamily="JetBrains Mono"
              >
                q{i}
              </text>
            </g>
          ))}

          {/* Gates */}
          {circuit.gates.map((gate, i) => (
            <motion.g
              key={gate.id}
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.03, duration: 0.3 }}
            >
              {gate.qubits.length === 1 ? (
                <SingleGate gate={gate} x={gateX(gate.depth)} y={qubitY(gate.qubits[0])} />
              ) : (
                <MultiGate gate={gate} x={gateX(gate.depth)} qubitY={qubitY} />
              )}
            </motion.g>
          ))}
        </svg>
      </div>
    </div>
  );
}

function SingleGate({ gate, x, y }: { gate: Gate; x: number; y: number }) {
  const color = GATE_COLORS[gate.type] || 'hsl(185 100% 50%)';
  const size = 32;

  return (
    <g>
      <rect
        x={x - size / 2}
        y={y - size / 2}
        width={size}
        height={size}
        rx={4}
        fill="hsl(220 20% 10%)"
        stroke={color}
        strokeWidth={1.5}
      />
      <text
        x={x}
        y={y + 4}
        textAnchor="middle"
        fill={color}
        fontSize={gate.type.length > 2 ? 9 : 11}
        fontFamily="JetBrains Mono"
        fontWeight={600}
      >
        {gate.type}
      </text>
    </g>
  );
}

function MultiGate({ gate, x, qubitY }: { gate: Gate; x: number; qubitY: (q: number) => number }) {
  const color = GATE_COLORS[gate.type] || 'hsl(185 100% 50%)';
  const y1 = qubitY(Math.min(...gate.qubits));
  const y2 = qubitY(Math.max(...gate.qubits));

  if (gate.type === 'CNOT') {
    return (
      <g>
        <line x1={x} y1={y1} x2={x} y2={y2} stroke={color} strokeWidth={1.5} />
        <circle cx={x} cy={qubitY(gate.qubits[0])} r={5} fill={color} />
        <circle cx={x} cy={qubitY(gate.qubits[1])} r={10} fill="none" stroke={color} strokeWidth={1.5} />
        <line x1={x} y1={qubitY(gate.qubits[1]) - 10} x2={x} y2={qubitY(gate.qubits[1]) + 10} stroke={color} strokeWidth={1.5} />
        <line x1={x - 10} y1={qubitY(gate.qubits[1])} x2={x + 10} y2={qubitY(gate.qubits[1])} stroke={color} strokeWidth={1.5} />
      </g>
    );
  }

  if (gate.type === 'SWAP') {
    return (
      <g>
        <line x1={x} y1={y1} x2={x} y2={y2} stroke={color} strokeWidth={1.5} />
        {gate.qubits.map(q => (
          <g key={q}>
            <line x1={x - 6} y1={qubitY(q) - 6} x2={x + 6} y2={qubitY(q) + 6} stroke={color} strokeWidth={2} />
            <line x1={x + 6} y1={qubitY(q) - 6} x2={x - 6} y2={qubitY(q) + 6} stroke={color} strokeWidth={2} />
          </g>
        ))}
      </g>
    );
  }

  return (
    <g>
      <line x1={x} y1={y1} x2={x} y2={y2} stroke={color} strokeWidth={1.5} />
      <rect x={x - 16} y={y1 - 16} width={32} height={y2 - y1 + 32} rx={4} fill="hsl(220 20% 10%)" stroke={color} strokeWidth={1.5} />
      <text x={x} y={(y1 + y2) / 2 + 4} textAnchor="middle" fill={color} fontSize={9} fontFamily="JetBrains Mono" fontWeight={600}>
        {gate.type}
      </text>
    </g>
  );
}
