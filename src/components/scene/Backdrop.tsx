import { Env } from "./Env";
import type { EnvName } from "@/lib/v5";

/** Fixed full-viewport environment (Assets 78-87) with a colour veil for text contrast. Decorative: never takes pointer input. */
export function Backdrop({ name, veil, position = "50% 50%", filter, priority = false }: { name: EnvName; veil: string; position?: string; filter?: string; priority?: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <Env name={name} position={position} priority={priority} className="!-z-0" style={filter ? { filter } : undefined} />
      <div className="absolute inset-0" style={{ background: veil }} />
    </div>
  );
}
