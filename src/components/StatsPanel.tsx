import { motion } from "framer-motion";
import type { OptimizationStats, OptimizationPass } from "@/lib/quantum-optimizer";

function StatCard({ label, before, after, unit = '' }: { label: string; before: number; after: number; unit?: string }) {
  const reduction = before > 0 ? ((before - after) / before * 100) : 0;
  const improved = after < before;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-lg border border-border bg-card/80 p-4 space-y-2"
    >
      <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{label}</p>
      <div className="flex items-end gap-3">
        <span className="text-2xl font-mono font-bold text-foreground">{after}{unit}</span>
        <span className="text-sm font-mono text-muted-foreground line-through">{before}{unit}</span>
      </div>
      {improved && (
        <p className="text-xs font-mono text-success">
          ↓ {reduction.toFixed(1)}% reduction
        </p>
      )}
    </motion.div>
  );
}

export default function StatsPanel({ stats, passes }: { stats: OptimizationStats; passes: OptimizationPass[] }) {
  return (
    <div className="space-y-4">
      <h3 className="text-sm font-mono text-muted-foreground uppercase tracking-wider">Optimization Results</h3>
      
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Gate Count" before={stats.originalGateCount} after={stats.optimizedGateCount} />
        <StatCard label="Circuit Depth" before={stats.originalDepth} after={stats.optimizedDepth} />
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-lg border border-border bg-card/80 p-4 space-y-2"
        >
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Time</p>
          <p className="text-2xl font-mono font-bold text-primary">{stats.timeMs.toFixed(2)}ms</p>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-lg border border-border bg-card/80 p-4 space-y-2"
        >
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Status</p>
          <p className="text-2xl font-mono font-bold text-success">✓ Valid</p>
        </motion.div>
      </div>

      {passes.length > 0 && (
        <div className="rounded-lg border border-border bg-card/50 overflow-hidden">
          <table className="w-full text-sm font-mono">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left p-3 text-muted-foreground text-xs uppercase">Pass</th>
                <th className="text-right p-3 text-muted-foreground text-xs uppercase">Gates Removed</th>
                <th className="text-right p-3 text-muted-foreground text-xs uppercase">Depth Δ</th>
              </tr>
            </thead>
            <tbody>
              {passes.map((pass, i) => (
                <motion.tr
                  key={i}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.1 }}
                  className="border-b border-border/50"
                >
                  <td className="p-3 text-foreground">{pass.name}</td>
                  <td className="p-3 text-right text-primary">{pass.gatesRemoved > 0 ? `-${pass.gatesRemoved}` : '—'}</td>
                  <td className="p-3 text-right text-success">{pass.depthReduction > 0 ? `-${pass.depthReduction}` : '—'}</td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
