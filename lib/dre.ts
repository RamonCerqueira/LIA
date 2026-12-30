import { readOnlyQuery, type DbTarget } from "./db";

export type LinhaDRE = { CodDRE: number; DRE: string; meses: number[]; total: number };

export async function getDRE(target: DbTarget): Promise<LinhaDRE[]> {
  const rows = await readOnlyQuery<Record<string, number | string>>(
    target,
    `SELECT d.CodDRE, d.DRE,
            ISNULL(t.V1,0) V1, ISNULL(t.V2,0) V2, ISNULL(t.V3,0) V3, ISNULL(t.V4,0) V4,
            ISNULL(t.V5,0) V5, ISNULL(t.V6,0) V6, ISNULL(t.V7,0) V7, ISNULL(t.V8,0) V8,
            ISNULL(t.V9,0) V9, ISNULL(t.V10,0) V10, ISNULL(t.V11,0) V11, ISNULL(t.V12,0) V12,
            ISNULL(t.Total,0) Total
     FROM DRE d LEFT JOIN T_DRE t ON t.CodDRE = d.CodDRE
     ORDER BY d.CodDRE`
  );
  return rows.map((r) => ({
    CodDRE: Number(r.CodDRE),
    DRE: String(r.DRE),
    meses: Array.from({ length: 12 }, (_, i) => Number(r[`V${i + 1}`])),
    total: Number(r.Total),
  }));
}
