import { build } from './indoor'
import { chamberPlan } from './chamberPlan'

// The facility's main room, built from its hand-drawn plan (chamberPlan.ts).
export function chamber() {
  return build(chamberPlan)
}
