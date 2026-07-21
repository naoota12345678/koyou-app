import { Employee, Contract } from "./types";

// 特定適用事業所判定（在職中かつ週30時間以上が51人以上）
// ※ 週30時間 = 通常週40時間の4分の3の近似。厚生年金被保険者数の母数に相当。
//   会社の通常週所定が40時間以外の場合は近似がずれる点に留意（契約作成画面で注意表示）。
export function calcIsTokutei(employees: Employee[], contracts: Contract[]): boolean {
  const activeEmpIds = new Set(employees.filter((e) => e.status === "active").map((e) => e.id));
  const count = contracts.filter((c) => {
    const h = c.weeklyHoursUnder ? c.weeklyHoursUnder - 1 : c.weeklyHours;
    return activeEmpIds.has(c.employeeId) && h >= 30;
  }).length;
  return count >= 51;
}

// 令和(y,m,d) → Date。無効なら null
function reiwaToDate(y: string, m: string, d: string): Date | null {
  const yy = Number(y), mm = Number(m), dd = Number(d);
  if (!yy || !mm || !dd) return null;
  return new Date(yy + 2018, mm - 1, dd);
}
function addMonths(date: Date, n: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + n);
  return d;
}

// 雇用見込み判定（社保「2か月超」・雇保「31日以上」）
// 無期＝常に満たす。有期は更新見込み or 契約期間で判定。日付不明は安全側（加入側）に倒す。
export function employmentProspect(
  isYuki: boolean,
  start: { y: string; m: string; d: string },
  end: { y: string; m: string; d: string },
  renewalType: string
): { overTwoMonths: boolean; atLeast31Days: boolean } {
  if (!isYuki) return { overTwoMonths: true, atLeast31Days: true };
  // 自動更新/更新あり/その他（不明は安全側）→ 見込みあり
  const hasRenewal =
    renewalType === "自動更新" || renewalType === "更新あり" || renewalType === "その他";
  if (hasRenewal) return { overTwoMonths: true, atLeast31Days: true };
  const s = reiwaToDate(start.y, start.m, start.d);
  const e = reiwaToDate(end.y, end.m, end.d);
  if (!s || !e) return { overTwoMonths: true, atLeast31Days: true };
  const overTwoMonths = e.getTime() > addMonths(s, 2).getTime();
  const days = Math.floor((e.getTime() - s.getTime()) / 86400000) + 1; // 開始日を含む
  const atLeast31Days = days >= 31;
  return { overTwoMonths, atLeast31Days };
}

// 個人の社保・雇用保険判定
export function calcInsurance(
  input: {
    weeklyHours: number;
    judgmentSalary: number; // 8.8万判定用の所定内賃金（通勤手当・固定残業・賞与は除外）
    studentType: string;
    overTwoMonths: boolean; // 社保: 2か月超の雇用見込み
    atLeast31Days: boolean; // 雇保: 31日以上の雇用見込み
    companyWeeklyHours?: number; // 会社の通常週所定（既定40）。4分の3基準の分母
  },
  isTokutei: boolean
): { socialInsurance: boolean; employmentInsurance: boolean } {
  const h = input.weeklyHours || 0;
  if (input.studentType === "昼間学生") {
    return { socialInsurance: false, employmentInsurance: false };
  }
  const companyWeekly =
    input.companyWeeklyHours && input.companyWeeklyHours > 0 ? input.companyWeeklyHours : 40;
  const threeQuarter = companyWeekly * 0.75;

  // 雇用保険: 週20時間以上 かつ 31日以上の雇用見込み
  const employmentInsurance = h >= 20 && input.atLeast31Days;

  let socialInsurance = false;
  if (h >= threeQuarter) {
    // 一般（4分の3基準）: 2か月超の見込みなら加入
    socialInsurance = input.overTwoMonths;
  } else if (isTokutei) {
    // 短時間労働者の特定適用: 週20時間以上・所定内賃金8.8万円以上・2か月超
    socialInsurance = h >= 20 && input.judgmentSalary >= 88000 && input.overTwoMonths;
  }

  return { socialInsurance, employmentInsurance };
}

// 書類種別の自動決定
export function calcDocumentType(isYuki: boolean, isKoyou: boolean): string {
  if (isKoyou && !isYuki) return "koyou_muki";
  if (isKoyou && isYuki) return "koyou_yuki";
  if (!isKoyou && !isYuki) return "roudou_muki";
  return "roudou_yuki";
}

export function documentTypeLabel(type: string): string {
  switch (type) {
    case "koyou_muki": return "雇用契約書（無期）";
    case "koyou_yuki": return "雇用契約書（有期）";
    case "roudou_muki": return "労働条件通知書（無期）";
    case "roudou_yuki": return "労働条件通知書（有期）";
    default: return "";
  }
}
