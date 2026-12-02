export type Company = {
  id: string;
  userId: string;
  name: string;
  address: string;
  representative: string;
  representativeTitle: string; // "代表取締役" | "代表社員" | "代表"
  phone: string;
  // 労働条件デフォルト
  defaultStartHour: string;
  defaultStartMinute: string;
  defaultEndHour: string;
  defaultEndMinute: string;
  defaultWeeklyHours: number;
  defaultWeeklyDays: number;
  payClosingDay: string;
  paymentDay: string;
  incrementDefault: boolean;
  bonusDefault: boolean;
  retirementAllowanceDefault: boolean;
  retirementAllowanceDetail: string;
  workRulesLocation: string;
  // 通常の労働者との待遇の相違（内容・理由）等の説明を求める窓口
  explanationDept: string;
  explanationPerson: string;
  explanationContact: string;
  // 雇用管理の改善等に関する事項に係る相談窓口
  consultationDept: string;
  consultationPerson: string;
  consultationContact: string;
  createdAt: unknown;
  updatedAt: unknown;
};

export type Department = {
  id: string;
  userId: string;
  name: string;
  address: string; // 就業場所
  startHour: string;
  startMinute: string;
  endHour: string;
  endMinute: string;
  createdAt: unknown;
  updatedAt: unknown;
};

export type Employee = {
  id: string;
  userId: string;
  departmentId: string; // 空文字 = 部署なし
  employeeNumber: string;
  name: string;
  furigana: string;
  gender: string; // "男" | "女" | ""
  birthYear: string;
  birthMonth: string;
  birthDay: string;
  address: string;
  email: string;
  hireYear: string;
  hireMonth: string;
  hireDay: string;
  jobContent: string;
  history: string;
  status: string; // active | leave | retired
  retiredAt: unknown;
  retirementReason: string;
  retirementRemarks: string;
  createdAt: unknown;
  updatedAt: unknown;
};

export type CondolenceLeaveType = "なし" | "無給" | "有給";

/** 慶弔休暇の扱いを取得。旧データ（condolenceLeaveType 未設定）は condolenceLeavePaid から判定する。 */
export function resolveCondolenceLeaveType(
  c: { condolenceLeaveType?: string; condolenceLeavePaid?: boolean }
): CondolenceLeaveType {
  if (c.condolenceLeaveType === "なし" || c.condolenceLeaveType === "無給" || c.condolenceLeaveType === "有給") {
    return c.condolenceLeaveType;
  }
  return c.condolenceLeavePaid ? "有給" : "無給";
}

export type Contract = {
  id: string;
  userId: string;
  departmentId: string;
  employeeId: string;
  documentType: string;
  // 基本情報
  issueDateYear: string;
  issueDateMonth: string;
  issueDateDay: string;
  // 雇用形態・契約期間
  employmentType: string;
  isYuki: boolean;
  isKoyou: boolean;
  contractStartYear: string;
  contractStartMonth: string;
  contractStartDay: string;
  contractEndYear: string;
  contractEndMonth: string;
  contractEndDay: string;
  renewalType: string;
  renewalJudgmentItems: string[];
  renewalLimitType: string; // "無" | "回数" | "期間"
  renewalLimitCount: number;
  renewalLimitYears: number;
  conditionChangeType: string; // "無" | "有"
  trialPeriodMonths: number;
  // 就業情報
  workplaceInitial: string;
  workplaceRange: string;
  jobContentInitial: string;
  jobContentRange: string;
  // 労働時間
  startHour: string;
  startMinute: string;
  endHour: string;
  endMinute: string;
  additionalShiftPatterns: { startHour: string; startMinute: string; endHour: string; endMinute: string }[];
  weeklyHours: number;
  weeklyHoursMax: number; // 範囲の上限（0なら範囲なし、例: weeklyHours=20, weeklyHoursMax=25 → "20〜25時間"）
  weeklyHoursUnder: number; // 「◯時間未満」表記（0=通常の数値表記。20→"20時間未満"、30→"30時間未満"。判定・計算は◯-1時間として扱う）
  weeklyDays: number;
  weeklyDaysMax: number; // 範囲の上限（0なら範囲なし）
  dependentCertNote: boolean; // 被扶養者認定に関する補足
  holidayType: string; // "シフト" | "固定" | "自由記載"
  holidayFixedDays: string[]; // 固定休の曜日（例: ["水", "日"]）
  holidayNote: string; // 自由記載の休日説明
  condolenceLeavePaid: boolean; // 旧フィールド。condolenceLeaveType が無い既存契約の判定用に残している
  condolenceLeaveType?: CondolenceLeaveType; // 慶弔休暇の扱い（未設定の既存契約は condolenceLeavePaid から判定）
  workTimeSystem: string; // "固定" | "変形1カ月" | "変形1年" | "変形1週間" | "フレックス" | "みなし事業場外" | "みなし専門型" | "みなし企画業務型"
  hasFlexibleSchedule: boolean; // 繰り上げ繰り下げの有無
  breakTimeType: string; // "法定" | "カスタム"
  breakTimeCustom: string; // 自由記載の休憩時間
  sideJobPolicy: string;
  teleworkAllowed: boolean;
  // 賃金
  salaryType: string;
  basicSalary: number;
  hourlyWage: number;
  fixedOvertimeAmount: number;
  fixedOvertimeHours: number;
  commuteAllowance: number;
  commuteAllowanceType: string; // "monthly" | "daily" | "teiki"（◯ヶ月分定期代）
  commutePassMonths?: number; // 定期代が何ヶ月分か（teiki のときのみ使用）
  commuteAllowanceMax: number;
  otherAllowances: { name: string; amount: number }[];
  totalSalary: number;
  paymentMethod: string; // "銀行振込" | "現金支給"
  payClosingDay: string;
  paymentDay: string;
  increment: boolean;
  bonus: boolean;
  retirementAllowance: boolean;
  retirementAllowanceDetail: string;
  // 社保・雇用保険
  socialInsurance: boolean;
  employmentInsurance: boolean;
  pensionFund: boolean; // 厚生年金基金
  socialInsuranceOverride: boolean;
  employmentInsuranceOverride: boolean;
  socialInsuranceCustomText: string; // 自由記載で社会保険欄を上書き（空ならデフォルト「イ厚生年金、ロ健康保険」）
  // 退職
  retirementAge: string; // 定年年齢（自由記載、既定は "60"）
  retirementNoticeDays: string; // 自己都合退職の届出（自由記載、既定は "30日以上前" 相当）
  // 就業規則保管場所（契約単位、空なら会社設定を利用）
  workRulesLocation: string;
  // 待遇の相違の説明窓口（契約単位、空なら会社設定を利用）
  explanationDept: string;
  explanationPerson: string;
  explanationContact: string;
  // 相談窓口（契約単位、空なら会社設定を利用）
  consultationDept: string;
  consultationPerson: string;
  consultationContact: string;
  // 控除
  hasDeduction: boolean;
  deductionItems: string[];
  // 管理情報
  studentType: string;
  recruitmentSource: string;
  remarks: string;
  // 送信管理
  sentAt: unknown;
  sentTo: string;
  // タイムスタンプ
  createdAt: unknown;
  updatedAt: unknown;
};

export const C = {
  navy: "#1C2B4A",
  gold: "#B8905A",
  cream: "#F4F1EC",
  pale: "#F7EEE0",
  green: "#2D6A4F",
  red: "#C53030",
  gray: "#777",
  light: "#e8e2da",
  white: "#fff",
};
