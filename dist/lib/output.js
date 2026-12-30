/**
 * Output helpers shared by commands: the --json escape hatch, definitive
 * empty states (AXI principles 1 and 5), and stable list schemas (principle 2).
 */
import { compact } from "./coerce.js";
export function renderResult(output, json) {
    if (json) {
        return JSON.stringify(output, null, 2);
    }
    return compact(output);
}
/** Build the definitive empty-state marker for a list command. */
export function emptyState(emptyMessage) {
    return { result: emptyMessage };
}
/**
 * Give every row the same keys (union across rows, missing cells as null) so
 * TOON keeps the compact tabular form instead of falling back to a list of
 * objects.
 */
export function stableRows(rows) {
    const keys = new Set();
    for (const row of rows) {
        for (const key of Object.keys(row))
            keys.add(key);
    }
    const order = [...keys];
    return rows.map((row) => {
        const out = {};
        for (const key of order) {
            const value = row[key];
            out[key] = value === undefined ? null : value;
        }
        return out;
    });
}
