import { useState, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import CircuitDiagram from "@/components/CircuitDiagram";
import StatsPanel from "@/components/StatsPanel";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  generateExampleCircuit,
  optimizeCircuit,
  parseCircuitString,
  type Circuit,
  type OptimizationResult,
  type OptimizationOptions,
} from "@/lib/quantum-optimizer";

const EXAMPLES = [
  { id: "redundant", label: "Redundant Gates" },
  { id: "qft-4", label: "QFT (4-qubit)" },
  { id: "ghz-state", label: "GHZ State" },
  { id: "bell-state", label: "Bell State" },
  { id: "random", label: "Random Circuit" },
];

export default function Index() {
  const [circuit, setCircuit] = useState<Circuit | null>(null);
  const [result, setResult] = useState<OptimizationResult | null>(null);
  const [selectedExample, setSelectedExample] = useState<string>("");
  const [customInput, setCustomInput] = useState<string>("3\nH 0\nCNOT 0,1\nH 0\nH 0\nCNOT 1,2\nRz 2 1.57");
  const [customError, setCustomError] = useState<string>("");
  const [inputMode, setInputMode] = useState<"text" | "image">("text");
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const [options, setOptions] = useState<OptimizationOptions>({
    gateCancellation: true,
    gateMerging: true,
    qubitRemapping: true,
  });

  const loadExample = useCallback((id: string) => {
    setSelectedExample(id);
    setCustomError("");
    const c = generateExampleCircuit(id);
    setCircuit(c);
    setResult(null);
  }, []);

  const loadCustomCircuit = useCallback(() => {
    try {
      setCustomError("");
      const c = parseCircuitString(customInput);
      setCircuit(c);
      setResult(null);
      setSelectedExample("");
    } catch (e: any) {
      setCustomError(e.message || "Invalid circuit definition");
    }
  }, [customInput]);

  const extractFromImage = useCallback(async () => {
    if (!uploadedImage) return;
    setIsExtracting(true);
    setCustomError("");
    try {
      const { data, error } = await supabase.functions.invoke("extract-circuit", {
        body: { imageBase64: uploadedImage },
      });

      if (error) throw new Error(error.message || "Failed to analyze image");
      if (data?.error) throw new Error(data.error);

      const circuitText = data.circuitText;
      if (!circuitText) throw new Error("No circuit data extracted from image");

      // Parse the extracted text into a circuit
      const c = parseCircuitString(circuitText);
      setCircuit(c);
      setResult(null);
      setSelectedExample("");
      setCustomInput(circuitText);
      toast({
        title: "Circuit extracted",
        description: `Found ${c.gates.length} gates on ${c.numQubits} qubits from the image.`,
      });
    } catch (e: any) {
      const msg = e.message || "Failed to extract circuit from image";
      setCustomError(msg);
      toast({ title: "Extraction failed", description: msg, variant: "destructive" });
    } finally {
      setIsExtracting(false);
    }
  }, [uploadedImage, toast]);

  const runOptimizer = useCallback(() => {
    if (!circuit) return;
    const r = optimizeCircuit(circuit, options);
    setResult(r);
  }, [circuit, options]);

  return (
    <div className="min-h-screen grid-bg">
      {/* Header */}
      <header className="border-b border-border bg-background/80 backdrop-blur-md sticky top-0 z-10">
        <div className="container max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-md bg-primary/20 border border-primary/40 flex items-center justify-center">
              <span className="text-primary font-mono text-sm font-bold">Q</span>
            </div>
            <div>
              <h1 className="text-lg font-display font-bold text-foreground">
                Quantum Circuit <span className="text-primary neon-text">Optimizer</span>
              </h1>
              <p className="text-xs font-mono text-muted-foreground">Depth reduction · Gate cancellation · Qubit remapping</p>
            </div>
          </div>
          {result && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full border border-success/30 bg-success/10"
            >
              <span className="w-2 h-2 rounded-full bg-success animate-pulse-neon" />
              <span className="text-xs font-mono text-success">Optimized</span>
            </motion.div>
          )}
        </div>
      </header>

      <main className="container max-w-7xl mx-auto px-4 py-8 space-y-8">
        {/* Controls */}
        <div className="grid md:grid-cols-2 gap-6">
          {/* Example selector */}
          <div className="space-y-3">
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Load Example Circuit</label>
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex.id}
                  onClick={() => loadExample(ex.id)}
                  className={`px-3 py-1.5 rounded-md text-sm font-mono transition-all border ${
                    selectedExample === ex.id
                      ? "border-primary bg-primary/10 text-primary neon-border"
                      : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  }`}
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>

          {/* Custom circuit input */}
          <div className="md:col-span-2 space-y-3">
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Or Define Your Own Circuit</label>

            {/* Tab switcher */}
            <div className="flex gap-1 p-1 rounded-md bg-card border border-border w-fit">
              <button
                onClick={() => setInputMode("text")}
                className={`px-3 py-1.5 rounded text-xs font-mono transition-all ${
                  inputMode === "text"
                    ? "bg-primary/15 text-primary border border-primary/30"
                    : "text-muted-foreground hover:text-foreground border border-transparent"
                }`}
              >
                ✎ Text Input
              </button>
              <button
                onClick={() => setInputMode("image")}
                className={`px-3 py-1.5 rounded text-xs font-mono transition-all ${
                  inputMode === "image"
                    ? "bg-primary/15 text-primary border border-primary/30"
                    : "text-muted-foreground hover:text-foreground border border-transparent"
                }`}
              >
                🖼 Image Upload
              </button>
            </div>

            {inputMode === "text" ? (
              <div className="grid md:grid-cols-[1fr_auto] gap-4 items-start">
                <div className="space-y-2">
                  <textarea
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    rows={6}
                    spellCheck={false}
                    className="w-full rounded-md border border-border bg-card px-3 py-2 text-sm font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/30 resize-y"
                    placeholder={"3\nH 0\nCNOT 0,1\nRz 2 1.57"}
                  />
                  {customError && (
                    <p className="text-xs font-mono text-destructive">{customError}</p>
                  )}
                  <p className="text-[11px] font-mono text-muted-foreground/60 leading-relaxed">
                    Line 1: number of qubits. Then one gate per line: <span className="text-muted-foreground">TYPE qubit[,qubit] [param]</span>
                    <br />
                    Gates: H, X, Y, Z, S, T, Rx, Ry, Rz, CNOT, CZ, SWAP, Toffoli
                  </p>
                </div>
                <button
                  onClick={loadCustomCircuit}
                  className="px-5 py-2.5 rounded-md text-sm font-mono font-semibold transition-all border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 hover:border-primary/60 active:scale-[0.98]"
                >
                  ⟩ Load Custom
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onload = (ev) => setUploadedImage(ev.target?.result as string);
                      reader.readAsDataURL(file);
                    }
                  }}
                />
                {!uploadedImage ? (
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-10 rounded-md border-2 border-dashed border-border bg-card/50 hover:border-primary/40 hover:bg-card transition-all flex flex-col items-center gap-3 group cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-lg border border-border bg-card flex items-center justify-center group-hover:border-primary/40 transition-colors">
                      <span className="text-2xl text-muted-foreground group-hover:text-primary transition-colors">📷</span>
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-mono text-muted-foreground group-hover:text-foreground transition-colors">
                        Click to upload a circuit diagram image
                      </p>
                      <p className="text-[11px] font-mono text-muted-foreground/50 mt-1">
                        PNG, JPG, WEBP — used as a visual reference
                      </p>
                    </div>
                  </button>
                ) : (
                  <div className="space-y-3">
                    <div className="relative rounded-md border border-border bg-card overflow-hidden">
                      <img
                        src={uploadedImage}
                        alt="Uploaded circuit diagram"
                        className="w-full max-h-64 object-contain p-2"
                      />
                      <button
                        onClick={() => {
                          setUploadedImage(null);
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                        className="absolute top-2 right-2 w-7 h-7 rounded-md bg-card/90 border border-border hover:border-destructive/50 hover:text-destructive flex items-center justify-center text-muted-foreground text-xs font-mono transition-all"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={extractFromImage}
                        disabled={isExtracting}
                        className="px-5 py-2.5 rounded-md text-sm font-mono font-semibold transition-all border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 hover:border-primary/60 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                      >
                        {isExtracting ? (
                          <>
                            <span className="w-3 h-3 border-2 border-primary/40 border-t-primary rounded-full animate-spin" />
                            Analyzing...
                          </>
                        ) : (
                          <>⟩ Extract & Load Circuit</>
                        )}
                      </button>
                      <p className="text-[11px] font-mono text-muted-foreground/60">
                        AI will extract gates from the image
                      </p>
                    </div>
                    {customError && (
                      <p className="text-xs font-mono text-destructive">{customError}</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Optimization options */}
          <div className="space-y-3">
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Optimization Passes</label>
            <div className="flex flex-wrap gap-3">
              {([
                ["gateCancellation", "Gate Cancellation"],
                ["gateMerging", "Gate Merging"],
                ["qubitRemapping", "Qubit Remapping"],
              ] as const).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 cursor-pointer group"
                >
                  <div
                    className={`w-4 h-4 rounded border transition-all flex items-center justify-center ${
                      options[key]
                        ? "border-primary bg-primary/20"
                        : "border-border bg-card"
                    }`}
                    onClick={() => setOptions((o) => ({ ...o, [key]: !o[key] }))}
                  >
                    {options[key] && <span className="text-primary text-xs">✓</span>}
                  </div>
                  <span
                    className="text-sm font-mono text-muted-foreground group-hover:text-foreground transition-colors"
                    onClick={() => setOptions((o) => ({ ...o, [key]: !o[key] }))}
                  >
                    {label}
                  </span>
                </label>
              ))}
            </div>

            <button
              onClick={runOptimizer}
              disabled={!circuit}
              className="mt-2 px-6 py-2.5 rounded-md text-sm font-mono font-semibold transition-all disabled:opacity-30 disabled:cursor-not-allowed bg-primary text-primary-foreground hover:shadow-[0_0_20px_hsl(185_100%_50%/0.3)] active:scale-[0.98]"
            >
              ▶ Optimize Circuit
            </button>
          </div>
        </div>

        {/* Circuit diagrams */}
        <AnimatePresence mode="wait">
          {circuit && (
            <motion.div
              key="circuits"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <CircuitDiagram circuit={circuit} label="Original Circuit" />

              {result && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-6"
                >
                  <CircuitDiagram circuit={result.optimized} label="Optimized Circuit" />
                  <StatsPanel stats={result.stats} passes={result.passes} />
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Empty state */}
        {!circuit && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col items-center justify-center py-24 space-y-4"
          >
            <div className="w-16 h-16 rounded-xl border border-border bg-card/50 flex items-center justify-center">
              <span className="text-3xl font-mono text-primary/40">⟨ψ|</span>
            </div>
            <p className="text-sm font-mono text-muted-foreground">Select an example circuit above to get started</p>
          </motion.div>
        )}
      </main>
    </div>
  );
}
