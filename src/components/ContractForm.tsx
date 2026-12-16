"use client";

import { useState, useEffect } from "react";
import { C, Company, Department, Contract, Employee, resolveCondolenceLeaveType } from "@/lib/types";
import { calcInsurance, calcIsTokutei, calcDocumentType, documentTypeLabel, employmentProspect } from "@/lib/insurance";
import { FormField, SmallInput, CheckField, SelectField, RadioGroup, TextareaField } from "./FormParts";
import ContractPreview from "./ContractPreview";
import { User } from "firebase/auth";
import { addDoc, updateDoc, doc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";

type ContractFormData = {
  issueDateYear: string;
  issueDateMonth: string;
  issueDateDay: string;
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
  renewalLimitType: string;
  renewalLimitCount: number;
  renewalLimitYears: number;
  conditionChangeType: string;
  trialPeriodMonths: number;
  workplaceInitial: string;
  workplaceRange: string;
  jobContentInitial: string;
  jobContentRange: string;
  startHour: string;
  startMinute: string;
  endHour: string;
  endMinute: string;
  additionalShiftPatterns: { startHour: string; startMinute: string; endHour: string; endMinute: string }[];
  weeklyHours: number;
  weeklyHoursMax: number;
  weeklyHoursUnder: number;
  weeklyDays: number;
  weeklyDaysMax: number;
  dependentCertNote: boolean;
  holidayType: string;
  holidayFixedDays: string[];
  holidayNote: string;
  condolenceLeaveType: string; // "なし" | "無給" | "有給"
  workTimeSystem: string;
  hasFlexibleSchedule: boolean;
  breakTimeType: string;
  breakTimeCustom: string;
  sideJobPolicy: string;
  teleworkAllowed: boolean;
  salaryType: string;
  basicSalary: number;
  hourlyWage: number;
  fixedOvertimeAmount: number;
  fixedOvertimeHours: number;
  commuteAllowance: number;
  commuteAllowanceType: string; // "monthly" | "daily" | "teiki"（◯ヶ月分定期代）
  commutePassMonths: number; // 定期代が何ヶ月分か（teiki のときのみ使用）
  commuteAllowanceMax: number;
  otherAllowances: { name: string; amount: number }[];
  totalSalary: number;
  paymentMethod: string;
  payClosingDay: string;
  paymentDay: string;
  increment: boolean;
  bonus: boolean;
  retirementAllowance: boolean;
  retirementAllowanceDetail: string;
  pensionFund: boolean;
  hasDeduction: boolean;
  deductionItems: string[];
  studentType: string;
  recruitmentSource: string;
  remarks: string;
  socialInsuranceOverride: boolean;
  employmentInsuranceOverride: boolean;
  socialInsuranceManual: boolean;
  employmentInsuranceManual: boolean;
  socialInsuranceCustomText: string;
  retirementAge: string;
  retirementNoticeDays: string;
  workRulesLocation: string;
  explanationDept: string;
  explanationPerson: string;
  explanationContact: string;
  consultationDept: string;
  consultationPerson: string;
  consultationContact: string;
};

type Props = {
  user: User;
  employee: Employee;
  company: Company | null;
  department: Department | undefined;
  allEmployees: Employee[];
  allContracts: Contract[];
  editContract?: Contract; // 編集対象（指定時は編集モード）
  previousContract?: Contract;
  onClose: () => void;
  onSaved: (contractId: string) => void;
};

const now = new Date();
const reiwaYear = String(now.getFullYear() - 2018);
const thisMonth = String(now.getMonth() + 1);
const thisDay = String(now.getDate());

export default function ContractForm({ user, employee, company, department, allEmployees, allContracts, editContract, previousContract, onClose, onSaved }: Props) {
  const isEdit = !!editContract;
  const [step, setStep] = useState(1);
  const [savedContract, setSavedContract] = useState<Contract | null>(null);
  const [showJudgmentInfo, setShowJudgmentInfo] = useState(false);

  // 編集時はその契約をベースに、新規は前回の契約をベースに
  const [form, setForm] = useState<ContractFormData>(() => {
    const prev = editContract || previousContract;
    return {
      issueDateYear: editContract?.issueDateYear || reiwaYear,
      issueDateMonth: editContract?.issueDateMonth || thisMonth,
      issueDateDay: editContract?.issueDateDay || thisDay,
      employmentType: prev?.employmentType || "正社員",
      isYuki: prev?.isYuki ?? false,
      isKoyou: prev?.isKoyou ?? true,
      contractStartYear: editContract?.contractStartYear || reiwaYear,
      contractStartMonth: editContract?.contractStartMonth || thisMonth,
      contractStartDay: editContract?.contractStartDay || "1",
      contractEndYear: prev?.contractEndYear || "",
      contractEndMonth: prev?.contractEndMonth || "",
      contractEndDay: prev?.contractEndDay || "",
      renewalType: prev?.renewalType || "自動更新",
      renewalLimitType: prev?.renewalLimitType || "無",
      renewalLimitCount: prev?.renewalLimitCount || 0,
      renewalLimitYears: prev?.renewalLimitYears || 0,
      conditionChangeType: prev?.conditionChangeType || "無",
      trialPeriodMonths: prev?.trialPeriodMonths ?? 3,
      workplaceInitial: prev?.workplaceInitial || department?.address || company?.address || "",
      workplaceRange: prev?.workplaceRange || "会社の定める事業所",
      jobContentInitial: prev?.jobContentInitial || "",
      jobContentRange: prev?.jobContentRange || "会社の定める業務",
      startHour: prev?.startHour || department?.startHour || company?.defaultStartHour || "9",
      startMinute: prev?.startMinute || department?.startMinute || company?.defaultStartMinute || "00",
      endHour: prev?.endHour || department?.endHour || company?.defaultEndHour || "18",
      endMinute: prev?.endMinute || department?.endMinute || company?.defaultEndMinute || "00",
      additionalShiftPatterns: prev?.additionalShiftPatterns || [],
      weeklyHours: prev?.weeklyHours || company?.defaultWeeklyHours || 40,
      weeklyHoursMax: prev?.weeklyHoursMax || 0,
      weeklyHoursUnder: prev?.weeklyHoursUnder || 0,
      weeklyDays: prev?.weeklyDays || company?.defaultWeeklyDays || 5,
      weeklyDaysMax: prev?.weeklyDaysMax || 0,
      dependentCertNote: prev?.dependentCertNote ?? false,
      holidayType: prev?.holidayType || "シフト",
      holidayFixedDays: prev?.holidayFixedDays || [],
      holidayNote: prev?.holidayNote || "",
      condolenceLeaveType: prev ? resolveCondolenceLeaveType(prev) : "無給",
      workTimeSystem: prev?.workTimeSystem || "固定",
      hasFlexibleSchedule: prev?.hasFlexibleSchedule ?? false,
      breakTimeType: prev?.breakTimeType || "法定",
      breakTimeCustom: prev?.breakTimeCustom || "",
      sideJobPolicy: prev?.sideJobPolicy || "届出制",
      teleworkAllowed: prev?.teleworkAllowed ?? false,
      salaryType: prev?.salaryType || "monthly",
      basicSalary: prev?.basicSalary || 0,
      hourlyWage: prev?.hourlyWage || 0,
      fixedOvertimeAmount: prev?.fixedOvertimeAmount || 0,
      fixedOvertimeHours: prev?.fixedOvertimeHours || 0,
      commuteAllowance: prev?.commuteAllowance || 0,
      commuteAllowanceType: prev?.commuteAllowanceType || "monthly",
      commutePassMonths: prev?.commutePassMonths || 0, // 初期値は空（定期代を選んだら必ず入力させる）
      commuteAllowanceMax: prev?.commuteAllowanceMax || 0,
      otherAllowances: prev?.otherAllowances || [],
      totalSalary: 0,
      paymentMethod: prev?.paymentMethod || "銀行振込",
      payClosingDay: prev?.payClosingDay || company?.payClosingDay || "末日",
      paymentDay: prev?.paymentDay || company?.paymentDay || "翌月25日",
      increment: prev?.increment ?? company?.incrementDefault ?? true,
      bonus: prev?.bonus ?? company?.bonusDefault ?? true,
      retirementAllowance: prev?.retirementAllowance ?? company?.retirementAllowanceDefault ?? false,
      retirementAllowanceDetail: prev?.retirementAllowanceDetail || "",
      pensionFund: prev?.pensionFund ?? false,
      hasDeduction: prev?.hasDeduction ?? true,
      deductionItems: prev?.deductionItems || ["所得税", "雇用保険", "社会保険"],
      studentType: prev?.studentType || "学生でない",
      recruitmentSource: prev?.recruitmentSource || "直接",
      remarks: editContract?.remarks || "",
      socialInsuranceOverride: editContract?.socialInsuranceOverride ?? false,
      employmentInsuranceOverride: editContract?.employmentInsuranceOverride ?? false,
      socialInsuranceManual: editContract?.socialInsurance ?? false,
      employmentInsuranceManual: editContract?.employmentInsurance ?? false,
      socialInsuranceCustomText: prev?.socialInsuranceCustomText || "",
      retirementAge: prev?.retirementAge || "60",
      retirementNoticeDays: prev?.retirementNoticeDays || "30日",
      workRulesLocation: prev?.workRulesLocation || company?.workRulesLocation || "",
      explanationDept: prev?.explanationDept || company?.explanationDept || "",
      explanationPerson: prev?.explanationPerson || company?.explanationPerson || "",
      explanationContact: prev?.explanationContact || company?.explanationContact || "",
      consultationDept: prev?.consultationDept || company?.consultationDept || "",
      consultationPerson: prev?.consultationPerson || company?.consultationPerson || "",
      consultationContact: prev?.consultationContact || company?.consultationContact || "",
    };
  });

  const f = (key: keyof ContractFormData, val: unknown) =>
    setForm((p) => ({ ...p, [key]: val }));

  // 「◯時間未満」表記時は ◯-1時間 として判定・計算（加入側に安全）
  const effectiveWeeklyHours = form.weeklyHoursUnder > 0 ? form.weeklyHoursUnder - 1 : form.weeklyHours;

  // 総支給額の自動計算
  const otherAllowancesTotal = form.otherAllowances.reduce((sum, a) => sum + (a.amount || 0), 0);
  useEffect(() => {
    let total = 0;
    if (form.salaryType === "monthly") {
      // 定期代（◯ヶ月分）は毎月支給ではないため総支給額に含めない
      const commuteMonthly = form.commuteAllowanceType === "teiki"
        ? 0
        : form.commuteAllowanceType === "daily"
        ? Math.round((form.commuteAllowance || 0) * (form.weeklyDays || 5) * 4.3)
        : (form.commuteAllowance || 0);
      total = (form.basicSalary || 0) + (form.fixedOvertimeAmount || 0) + commuteMonthly + otherAllowancesTotal;
    } else {
      total = (form.hourlyWage || 0) * (effectiveWeeklyHours || 0) * 4 + (form.commuteAllowanceType === "teiki" ? 0 : (form.commuteAllowance || 0)) + otherAllowancesTotal;
    }
    f("totalSalary", total);
  }, [form.basicSalary, form.hourlyWage, form.fixedOvertimeAmount, form.commuteAllowance, form.commuteAllowanceType, form.weeklyDays, form.salaryType, effectiveWeeklyHours, otherAllowancesTotal]);

  // 8.8万円判定用の所定内賃金（基本給＋その他手当。通勤手当・固定残業・賞与は法令上除外）
  const judgmentSalary = form.salaryType === "monthly"
    ? (form.basicSalary || 0) + otherAllowancesTotal
    : Math.round((form.hourlyWage || 0) * (effectiveWeeklyHours || 0) * (52 / 12)) + otherAllowancesTotal;

  // 雇用見込み（社保「2か月超」・雇保「31日以上」）
  const prospect = employmentProspect(
    form.isYuki,
    { y: form.contractStartYear, m: form.contractStartMonth, d: form.contractStartDay },
    { y: form.contractEndYear, m: form.contractEndMonth, d: form.contractEndDay },
    form.renewalType
  );

  // 社保・雇用保険の自動判定
  const isTokutei = calcIsTokutei(allEmployees, allContracts);
  const autoInsurance = calcInsurance(
    {
      weeklyHours: effectiveWeeklyHours,
      judgmentSalary,
      studentType: form.studentType,
      overTwoMonths: prospect.overTwoMonths,
      atLeast31Days: prospect.atLeast31Days,
      companyWeeklyHours: company?.defaultWeeklyHours,
    },
    isTokutei
  );
  const finalSocial = form.socialInsuranceOverride ? form.socialInsuranceManual : autoInsurance.socialInsurance;
  const finalEmployment = form.employmentInsuranceOverride ? form.employmentInsuranceManual : autoInsurance.employmentInsurance;
  const documentType = calcDocumentType(form.isYuki, form.isKoyou);

  // 保存
  const [saving, setSaving] = useState(false);
  const handleSave = async () => {
    if (form.commuteAllowanceType === "teiki" && form.commuteAllowance > 0 && !(form.commutePassMonths >= 1 && form.commutePassMonths <= 12)) {
      alert("通勤手当の定期代が「何ヶ月分」かを 1〜12 の数字で入力してください（賃金・保険の画面）");
      return;
    }
    setSaving(true);
    try {
    const data = {
      userId: user.uid,
      departmentId: employee.departmentId || "",
      employeeId: employee.id,
      documentType,
      issueDateYear: form.issueDateYear,
      issueDateMonth: form.issueDateMonth,
      issueDateDay: form.issueDateDay,
      employmentType: form.employmentType,
      isYuki: form.isYuki,
      isKoyou: form.isKoyou,
      contractStartYear: form.contractStartYear,
      contractStartMonth: form.contractStartMonth,
      contractStartDay: form.contractStartDay,
      contractEndYear: form.contractEndYear,
      contractEndMonth: form.contractEndMonth,
      contractEndDay: form.contractEndDay,
      renewalType: form.renewalType,
      renewalLimitType: form.renewalLimitType,
      renewalLimitCount: form.renewalLimitCount,
      renewalLimitYears: form.renewalLimitYears,
      conditionChangeType: form.conditionChangeType,
      trialPeriodMonths: form.trialPeriodMonths,
      workplaceInitial: form.workplaceInitial,
      workplaceRange: form.workplaceRange,
      jobContentInitial: form.jobContentInitial,
      jobContentRange: form.jobContentRange,
      startHour: form.startHour,
      startMinute: form.startMinute,
      endHour: form.endHour,
      endMinute: form.endMinute,
      additionalShiftPatterns: form.additionalShiftPatterns,
      weeklyHours: form.weeklyHours,
      weeklyHoursMax: form.weeklyHoursMax,
      weeklyHoursUnder: form.weeklyHoursUnder,
      weeklyDays: form.weeklyDays,
      weeklyDaysMax: form.weeklyDaysMax,
      dependentCertNote: form.dependentCertNote,
      holidayType: form.holidayType,
      holidayFixedDays: form.holidayFixedDays,
      holidayNote: form.holidayNote,
      condolenceLeaveType: form.condolenceLeaveType,
      condolenceLeavePaid: form.condolenceLeaveType === "有給", // 旧フィールドも互換のため保存
      workTimeSystem: form.workTimeSystem,
      hasFlexibleSchedule: form.hasFlexibleSchedule,
      breakTimeType: form.breakTimeType,
      breakTimeCustom: form.breakTimeCustom,
      sideJobPolicy: form.sideJobPolicy,
      teleworkAllowed: form.teleworkAllowed,
      salaryType: form.salaryType,
      basicSalary: form.basicSalary,
      hourlyWage: form.hourlyWage,
      fixedOvertimeAmount: form.fixedOvertimeAmount,
      fixedOvertimeHours: form.fixedOvertimeHours,
      commuteAllowance: form.commuteAllowance,
      commuteAllowanceType: form.commuteAllowanceType,
      commutePassMonths: form.commutePassMonths,
      commuteAllowanceMax: form.commuteAllowanceMax,
      otherAllowances: form.otherAllowances,
      totalSalary: form.totalSalary,
      paymentMethod: form.paymentMethod,
      payClosingDay: form.payClosingDay,
      paymentDay: form.paymentDay,
      increment: form.increment,
      bonus: form.bonus,
      retirementAllowance: form.retirementAllowance,
      retirementAllowanceDetail: form.retirementAllowanceDetail,
      socialInsurance: finalSocial,
      employmentInsurance: finalEmployment,
      pensionFund: form.pensionFund,
      socialInsuranceOverride: form.socialInsuranceOverride,
      employmentInsuranceOverride: form.employmentInsuranceOverride,
      socialInsuranceCustomText: form.socialInsuranceCustomText,
      retirementAge: form.retirementAge,
      retirementNoticeDays: form.retirementNoticeDays,
      workRulesLocation: form.workRulesLocation,
      explanationDept: form.explanationDept,
      explanationPerson: form.explanationPerson,
      explanationContact: form.explanationContact,
      consultationDept: form.consultationDept,
      consultationPerson: form.consultationPerson,
      consultationContact: form.consultationContact,
      hasDeduction: form.hasDeduction,
      deductionItems: form.deductionItems,
      studentType: form.studentType,
      recruitmentSource: form.recruitmentSource,
      remarks: form.remarks,
      updatedAt: serverTimestamp(),
    };
    if (isEdit && editContract) {
      await updateDoc(doc(db, "contracts", editContract.id), data);
      setSavedContract({ ...data, id: editContract.id, sentAt: editContract.sentAt, sentTo: editContract.sentTo, createdAt: editContract.createdAt } as Contract);
    } else {
      const fullData = { ...data, sentAt: null, sentTo: "", createdAt: serverTimestamp() };
      const docRef = await addDoc(collection(db, "contracts"), fullData);
      setSavedContract({ ...fullData, id: docRef.id } as Contract);
    }
    } catch (e) {
      console.error("保存エラー:", e);
      alert("保存に失敗しました: " + (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const stepTitles = ["雇用形態", "就業情報", "労働時間", "賃金・保険", "確認"];

  if (savedContract) {
    return (
      <ContractPreview
        contract={savedContract}
        employee={employee}
        company={company}
        onClose={() => onSaved(savedContract.id)}
      />
    );
  }

  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{ background: C.white, borderRadius: 12, padding: 32, width: 620, maxHeight: "85vh", overflow: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h2 style={{ fontSize: 18, fontWeight: 700, color: C.navy }}>
            {employee.name} さんの契約書{isEdit ? "編集" : "作成"}
          </h2>
          <span style={{ fontSize: 12, color: C.gray }}>
            {isEdit ? "編集" : previousContract ? "契約更新" : "新規契約"}
          </span>
        </div>

        {/* 発行日 */}
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 16, padding: "8px 12px", background: C.cream, borderRadius: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: C.gray }}>発行日（令和）</span>
          <SmallInput value={form.issueDateYear} onChange={(v) => f("issueDateYear", v)} width={45} />
          <span style={{ fontSize: 12 }}>年</span>
          <SmallInput value={form.issueDateMonth} onChange={(v) => f("issueDateMonth", v)} width={40} />
          <span style={{ fontSize: 12 }}>月</span>
          <SmallInput value={form.issueDateDay} onChange={(v) => f("issueDateDay", v)} width={40} />
          <span style={{ fontSize: 12 }}>日</span>
        </div>

        {/* ステップインジケーター */}
        <div style={{ display: "flex", gap: 4, marginBottom: 20 }}>
          {stepTitles.map((t, i) => (
            <div
              key={i}
              style={{
                flex: 1, textAlign: "center", padding: "6px 0", fontSize: 11,
                fontWeight: step === i + 1 ? 700 : 400,
                color: step === i + 1 ? C.white : C.gray,
                background: step === i + 1 ? C.navy : step > i + 1 ? C.gold + "44" : C.cream,
                borderRadius: 4, cursor: "pointer",
              }}
              onClick={() => setStep(i + 1)}
            >
              {i + 1}. {t}
            </div>
          ))}
        </div>

        {/* STEP1: 雇用形態 */}
        {step === 1 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <SelectField
              label="雇用形態"
              value={form.employmentType}
              onChange={(v) => f("employmentType", v)}
              options={[
                { value: "正社員", label: "正社員" },
                { value: "短時間正社員", label: "短時間正社員" },
                { value: "契約社員", label: "契約社員" },
                { value: "パートタイマー", label: "パートタイマー" },
                { value: "アルバイト", label: "アルバイト" },
                { value: "嘱託", label: "嘱託" },
              ]}
            />
            <RadioGroup
              label="契約期間"
              value={form.isYuki ? "yuki" : "muki"}
              onChange={(v) => f("isYuki", v === "yuki")}
              options={[
                { value: "muki", label: "無期（期間の定めなし）" },
                { value: "yuki", label: "有期（期間の定めあり）" },
              ]}
            />
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#555", marginBottom: 4 }}>契約開始日（令和）</div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <SmallInput value={form.contractStartYear} onChange={(v) => f("contractStartYear", v)} width={50} />
                <span style={{ fontSize: 13 }}>年</span>
                <SmallInput value={form.contractStartMonth} onChange={(v) => f("contractStartMonth", v)} width={50} />
                <span style={{ fontSize: 13 }}>月</span>
                <SmallInput value={form.contractStartDay} onChange={(v) => f("contractStartDay", v)} width={50} />
                <span style={{ fontSize: 13 }}>日</span>
              </div>
            </div>
            {form.isYuki ? (
              <>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#555", marginBottom: 4 }}>契約終了日（令和）</div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <SmallInput value={form.contractEndYear} onChange={(v) => f("contractEndYear", v)} width={50} />
                    <span style={{ fontSize: 13 }}>年</span>
                    <SmallInput value={form.contractEndMonth} onChange={(v) => f("contractEndMonth", v)} width={50} />
                    <span style={{ fontSize: 13 }}>月</span>
                    <SmallInput value={form.contractEndDay} onChange={(v) => f("contractEndDay", v)} width={50} />
                    <span style={{ fontSize: 13 }}>日</span>
                  </div>
                </div>
                <SelectField label="更新" value={form.renewalType} onChange={(v) => f("renewalType", v)} options={[
                  { value: "自動更新", label: "自動更新" }, { value: "更新あり", label: "更新あり" },
                  { value: "更新なし", label: "更新なし" }, { value: "その他", label: "その他" },
                ]} />
                <RadioGroup label="更新上限" value={form.renewalLimitType} onChange={(v) => f("renewalLimitType", v)} options={[
                  { value: "無", label: "無" }, { value: "回数", label: "回数で制限" }, { value: "期間", label: "期間で制限" },
                ]} />
                {form.renewalLimitType === "回数" && (
                  <FormField label="更新上限（回）" value={String(form.renewalLimitCount)} onChange={(v) => f("renewalLimitCount", Number(v) || 0)} type="number" />
                )}
                {form.renewalLimitType === "期間" && (
                  <FormField label="通算契約期間（年）" value={String(form.renewalLimitYears)} onChange={(v) => f("renewalLimitYears", Number(v) || 0)} type="number" />
                )}
                <RadioGroup label="無期転換時の労働条件変更" value={form.conditionChangeType} onChange={(v) => f("conditionChangeType", v)} options={[
                  { value: "無", label: "無" }, { value: "有", label: "有" },
                ]} />
              </>
            ) : (
              <FormField label="試用期間（月数）" value={String(form.trialPeriodMonths)} onChange={(v) => f("trialPeriodMonths", Number(v) || 0)} type="number" />
            )}
            <RadioGroup
              label="書類種別"
              value={form.isKoyou ? "koyou" : "roudou"}
              onChange={(v) => f("isKoyou", v === "koyou")}
              options={[
                { value: "koyou", label: "雇用契約書（署名欄あり）" },
                { value: "roudou", label: "労働条件通知書（通知形式）" },
              ]}
            />
            <div style={{ padding: "8px 12px", background: C.pale, borderRadius: 6, fontSize: 13, color: C.navy }}>
              作成書類: <strong>{documentTypeLabel(documentType)}</strong>
            </div>
          </div>
        )}

        {/* STEP2: 就業情報 */}
        {step === 2 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <FormField label="就業の場所（雇入れ直後）" value={form.workplaceInitial} onChange={(v) => f("workplaceInitial", v)} />
            <FormField label="就業の場所（変更の範囲）" value={form.workplaceRange} onChange={(v) => f("workplaceRange", v)} placeholder="会社の定める事業所" />
            <FormField label="業務内容（雇入れ直後）" value={form.jobContentInitial} onChange={(v) => f("jobContentInitial", v)} />
            <FormField label="業務内容（変更の範囲）" value={form.jobContentRange} onChange={(v) => f("jobContentRange", v)} placeholder="会社の定める業務" />
            <SelectField label="学生区分" value={form.studentType} onChange={(v) => f("studentType", v)} options={[
              { value: "学生でない", label: "学生でない" }, { value: "昼間学生", label: "昼間学生" }, { value: "夜間・通信・定時制", label: "夜間・通信・定時制" },
            ]} />
            <SelectField label="採用経路" value={form.recruitmentSource} onChange={(v) => f("recruitmentSource", v)} options={[
              { value: "直接", label: "直接応募" }, { value: "ハローワーク", label: "ハローワーク" }, { value: "紹介", label: "紹介" }, { value: "その他", label: "その他" },
            ]} />
          </div>
        )}

        {/* STEP3: 労働時間 */}
        {step === 3 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#555", marginBottom: 4 }}>始業・終業（パターン1）</div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <SmallInput value={form.startHour} onChange={(v) => f("startHour", v)} width={50} />
                <span>:</span>
                <SmallInput value={form.startMinute} onChange={(v) => f("startMinute", v)} width={50} />
                <span style={{ fontSize: 13, margin: "0 8px" }}>〜</span>
                <SmallInput value={form.endHour} onChange={(v) => f("endHour", v)} width={50} />
                <span>:</span>
                <SmallInput value={form.endMinute} onChange={(v) => f("endMinute", v)} width={50} />
              </div>
              {form.additionalShiftPatterns.map((sh, i) => (
                <div key={i} style={{ marginTop: 8 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#555", marginBottom: 4 }}>始業・終業（パターン{i + 2}）</div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <SmallInput value={sh.startHour} onChange={(v) => { const arr = [...form.additionalShiftPatterns]; arr[i] = { ...arr[i], startHour: v }; f("additionalShiftPatterns", arr); }} width={50} />
                    <span>:</span>
                    <SmallInput value={sh.startMinute} onChange={(v) => { const arr = [...form.additionalShiftPatterns]; arr[i] = { ...arr[i], startMinute: v }; f("additionalShiftPatterns", arr); }} width={50} />
                    <span style={{ fontSize: 13, margin: "0 8px" }}>〜</span>
                    <SmallInput value={sh.endHour} onChange={(v) => { const arr = [...form.additionalShiftPatterns]; arr[i] = { ...arr[i], endHour: v }; f("additionalShiftPatterns", arr); }} width={50} />
                    <span>:</span>
                    <SmallInput value={sh.endMinute} onChange={(v) => { const arr = [...form.additionalShiftPatterns]; arr[i] = { ...arr[i], endMinute: v }; f("additionalShiftPatterns", arr); }} width={50} />
                    <button type="button" onClick={() => { const arr = form.additionalShiftPatterns.filter((_, j) => j !== i); f("additionalShiftPatterns", arr); }} style={{ marginLeft: 8, padding: "2px 8px", fontSize: 11, color: C.red, background: "none", border: "none", cursor: "pointer" }}>✕</button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => f("additionalShiftPatterns", [...form.additionalShiftPatterns, { startHour: "", startMinute: "00", endHour: "", endMinute: "00" }])}
                style={{ marginTop: 8, padding: "4px 12px", fontSize: 11, color: C.navy, background: C.pale, border: "none", borderRadius: 4, cursor: "pointer" }}
              >
                + シフトパターン追加
              </button>
            </div>
            <SelectField label="労働時間制度" value={form.workTimeSystem} onChange={(v) => f("workTimeSystem", v)} options={[
              { value: "固定", label: "固定" },
              { value: "変形1カ月", label: "変形労働時間制（1カ月単位）" },
              { value: "変形1年", label: "変形労働時間制（1年単位）" },
              { value: "変形1週間", label: "変形労働時間制（1週間単位）" },
              { value: "フレックス", label: "フレックスタイム制" },
              { value: "みなし事業場外", label: "みなし労働（事業場外）" },
              { value: "みなし専門型", label: "みなし労働（専門型裁量）" },
              { value: "みなし企画業務型", label: "みなし労働（企画業務型）" },
            ]} />
            <CheckField label="始業・終業の繰り上げ・繰り下げあり" checked={form.hasFlexibleSchedule} onChange={(v) => f("hasFlexibleSchedule", v)} />
            <SelectField label="週所定労働時間の表記" value={String(form.weeklyHoursUnder)} onChange={(v) => f("weeklyHoursUnder", Number(v) || 0)} options={[
              { value: "0", label: "数値で指定（範囲可）" },
              { value: "20", label: "20時間未満" },
              { value: "30", label: "30時間未満" },
            ]} />
            {form.weeklyHoursUnder > 0 ? (
              <div style={{ fontSize: 11, color: "#b26a00", background: "#fff8e1", borderRadius: 4, padding: "6px 10px" }}>
                契約書には「週{form.weeklyHoursUnder}時間未満」と記載されます。社会保険・雇用保険の判定と時給の総支給額は週{form.weeklyHoursUnder - 1}時間として計算します（加入側に安全な扱い）。
              </div>
            ) : (
              <div style={{ display: "flex", gap: 16, alignItems: "flex-end" }}>
                <FormField label="週所定労働時間" value={String(form.weeklyHours)} onChange={(v) => f("weeklyHours", Number(v) || 0)} type="number" />
                <span style={{ fontSize: 13, paddingBottom: 8 }}>〜</span>
                <FormField label="上限（0で範囲なし）" value={String(form.weeklyHoursMax)} onChange={(v) => f("weeklyHoursMax", Number(v) || 0)} type="number" />
              </div>
            )}
            <div style={{ display: "flex", gap: 16, alignItems: "flex-end" }}>
              <FormField label="週所定労働日数" value={String(form.weeklyDays)} onChange={(v) => f("weeklyDays", Number(v) || 0)} type="number" />
              <span style={{ fontSize: 13, paddingBottom: 8 }}>〜</span>
              <FormField label="上限（0で範囲なし）" value={String(form.weeklyDaysMax)} onChange={(v) => f("weeklyDaysMax", Number(v) || 0)} type="number" />
            </div>
            <RadioGroup label="休日" value={form.holidayType} onChange={(v) => f("holidayType", v)} options={[
              { value: "シフト", label: "シフトによる休日" }, { value: "固定", label: "固定曜日" }, { value: "自由記載", label: "自由記載" },
            ]} />
            {form.holidayType === "固定" && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {["月", "火", "水", "木", "金", "土", "日"].map((d) => (
                  <CheckField key={d} label={d} checked={form.holidayFixedDays.includes(d)} onChange={(v) => {
                    const days = v ? [...form.holidayFixedDays, d] : form.holidayFixedDays.filter((x) => x !== d);
                    f("holidayFixedDays", days);
                  }} />
                ))}
              </div>
            )}
            {form.holidayType === "自由記載" && (
              <TextareaField label="休日（自由記載）" value={form.holidayNote} onChange={(v) => f("holidayNote", v)} placeholder="例：日曜日、会社が指定した水曜日、会社が指定した国民の祝日、その他会社が指定した日" rows={3} />
            )}
            <RadioGroup label="慶弔休暇" value={form.condolenceLeaveType} onChange={(v) => f("condolenceLeaveType", v)} options={[
              { value: "無給", label: "無給" }, { value: "有給", label: "有給" }, { value: "なし", label: "設けない" },
            ]} />
            <RadioGroup label="休憩時間" value={form.breakTimeType} onChange={(v) => f("breakTimeType", v)} options={[
              { value: "法定", label: "法定通り（6h超→45分、8h超→60分）" }, { value: "カスタム", label: "自由記載" },
            ]} />
            {form.breakTimeType === "カスタム" && (
              <FormField label="休憩時間（自由記載）" value={form.breakTimeCustom} onChange={(v) => f("breakTimeCustom", v)} placeholder="例：90分" />
            )}
            <RadioGroup label="副業" value={form.sideJobPolicy} onChange={(v) => f("sideJobPolicy", v)} options={[
              { value: "禁止", label: "禁止" }, { value: "許可", label: "許可" }, { value: "届出制", label: "届出制" },
            ]} />
            <CheckField label="テレワーク勤務あり" checked={form.teleworkAllowed} onChange={(v) => f("teleworkAllowed", v)} />
          </div>
        )}

        {/* STEP4: 賃金・保険 */}
        {step === 4 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <RadioGroup label="賃金区分" value={form.salaryType} onChange={(v) => f("salaryType", v)} options={[
              { value: "monthly", label: "月給制" }, { value: "hourly", label: "時給制" },
            ]} />
            {form.salaryType === "monthly" ? (
              <FormField label="基本給（円/月）" value={String(form.basicSalary || "")} onChange={(v) => f("basicSalary", Number(v) || 0)} type="number" />
            ) : (
              <FormField label="時給（円）" value={String(form.hourlyWage || "")} onChange={(v) => f("hourlyWage", Number(v) || 0)} type="number" />
            )}
            <div style={{ display: "flex", gap: 16 }}>
              <FormField label="固定残業手当（円/月）" value={String(form.fixedOvertimeAmount || "")} onChange={(v) => f("fixedOvertimeAmount", Number(v) || 0)} type="number" />
              <FormField label="固定残業（時間/月）" value={String(form.fixedOvertimeHours || "")} onChange={(v) => f("fixedOvertimeHours", Number(v) || 0)} type="number" />
            </div>
            <div>
              <RadioGroup label="通勤手当" value={form.commuteAllowanceType} onChange={(v) => f("commuteAllowanceType", v)} options={[
                { value: "monthly", label: "月額" }, { value: "daily", label: "日額" }, { value: "teiki", label: "定期代（◯ヶ月分）" },
              ]} />
              <div style={{ display: "flex", gap: 16, marginTop: 8 }}>
                {form.commuteAllowanceType === "teiki" && (
                  <FormField label="何ヶ月分の定期代か" value={String(form.commutePassMonths || "")} onChange={(v) => f("commutePassMonths", Math.max(0, Math.floor(Number(v) || 0)))} type="number" placeholder="例：3（1〜12）" />
                )}
                <FormField label={form.commuteAllowanceType === "teiki" ? `通勤手当（${form.commutePassMonths || "◯"}ヶ月分の定期代・円）` : form.commuteAllowanceType === "daily" ? "通勤手当（円/日）" : "通勤手当（円/月）"} value={String(form.commuteAllowance || "")} onChange={(v) => f("commuteAllowance", Number(v) || 0)} type="number" />
                {form.commuteAllowanceType !== "teiki" && (
                  <FormField label="上限（円/月）" value={String(form.commuteAllowanceMax || "")} onChange={(v) => f("commuteAllowanceMax", Number(v) || 0)} type="number" placeholder="0 = 上限なし" />
                )}
              </div>
              {form.commuteAllowanceType === "teiki" && (
                <div style={{ fontSize: 11, color: "#b26a00", background: "#fff8e1", borderRadius: 4, padding: "6px 10px", marginTop: 8 }}>
                  {form.commutePassMonths || "◯"}ヶ月分の定期代の金額を入力してください。契約書には「{form.commutePassMonths || "◯"}ヶ月毎に支給」と記載され、総支給額には含めません。
                </div>
              )}
            </div>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "#555" }}>その他の手当</div>
                <button type="button" onClick={() => f("otherAllowances", [...form.otherAllowances, { name: "", amount: 0 }])} style={{ padding: "2px 10px", fontSize: 11, color: C.navy, background: C.pale, border: "none", borderRadius: 4, cursor: "pointer" }}>+ 追加</button>
              </div>
              {form.otherAllowances.map((a, i) => (
                <div key={i} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
                  <input value={a.name} onChange={(e) => { const arr = [...form.otherAllowances]; arr[i] = { ...arr[i], name: e.target.value }; f("otherAllowances", arr); }} placeholder="手当名（例: 住宅手当）" style={{ flex: 1, padding: "6px 10px", border: "1px solid #e8e2da", borderRadius: 6, fontSize: 13 }} />
                  <input type="number" value={a.amount || ""} onChange={(e) => { const arr = [...form.otherAllowances]; arr[i] = { ...arr[i], amount: Number(e.target.value) || 0 }; f("otherAllowances", arr); }} placeholder="金額" style={{ width: 100, padding: "6px 10px", border: "1px solid #e8e2da", borderRadius: 6, fontSize: 13 }} />
                  <span style={{ fontSize: 12, color: C.gray }}>円/月</span>
                  <button type="button" onClick={() => { const arr = form.otherAllowances.filter((_, j) => j !== i); f("otherAllowances", arr); }} style={{ padding: "2px 8px", fontSize: 11, color: C.red, background: "none", border: "none", cursor: "pointer" }}>✕</button>
                </div>
              ))}
            </div>
            {form.salaryType === "monthly" && form.commuteAllowanceType !== "daily" && (
              <div style={{ padding: "8px 12px", background: C.pale, borderRadius: 6, fontSize: 14, color: C.navy }}>
                総支給額: <strong>{form.totalSalary.toLocaleString()}円</strong>
                {form.commuteAllowanceType === "teiki" && form.commuteAllowance > 0 && <span style={{ fontSize: 12 }}>（通勤手当を除く）</span>}
              </div>
            )}
            <RadioGroup label="支払方法" value={form.paymentMethod} onChange={(v) => f("paymentMethod", v)} options={[
              { value: "銀行振込", label: "銀行振込" }, { value: "現金支給", label: "現金支給" },
            ]} />
            <div style={{ display: "flex", gap: 16 }}>
              <FormField label="賃金締切日" value={form.payClosingDay} onChange={(v) => f("payClosingDay", v)} />
              <FormField label="支払日" value={form.paymentDay} onChange={(v) => f("paymentDay", v)} />
            </div>
            <div>
              <CheckField label="賃金支払時の控除あり" checked={form.hasDeduction} onChange={(v) => f("hasDeduction", v)} />
              {!form.hasDeduction && (
                <div style={{ fontSize: 12, color: C.gray, marginTop: 6 }}>
                  チェックを入れると、所得税などの控除項目を選べます。
                </div>
              )}
              {form.hasDeduction && (
                <div style={{ display: "flex", gap: 16, marginTop: 8 }}>
                  {["所得税", "住民税", "雇用保険", "社会保険"].map((item) => (
                    <CheckField key={item} label={item} checked={form.deductionItems.includes(item)} onChange={(v) => {
                      if (v) f("deductionItems", [...form.deductionItems, item]);
                      else f("deductionItems", form.deductionItems.filter((i: string) => i !== item));
                    }} />
                  ))}
                </div>
              )}
            </div>
            <div style={{ display: "flex", gap: 20 }}>
              <CheckField label="昇給あり" checked={form.increment} onChange={(v) => f("increment", v)} />
              <CheckField label="賞与あり" checked={form.bonus} onChange={(v) => f("bonus", v)} />
              <CheckField label="退職金あり" checked={form.retirementAllowance} onChange={(v) => f("retirementAllowance", v)} />
            </div>
            <div style={{ borderTop: `1px solid ${C.light}`, paddingTop: 14, marginTop: 4 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.navy, marginBottom: 10 }}>社会保険・雇用保険（自動判定）</div>
              <div style={{ display: "flex", gap: 24, marginBottom: 8, alignItems: "center", flexWrap: "wrap" }}>
                <div style={{ fontSize: 13 }}>社会保険: <strong style={{ color: finalSocial ? C.green : C.red }}>{finalSocial ? "加入" : "非加入"}</strong></div>
                <div style={{ fontSize: 13 }}>雇用保険: <strong style={{ color: finalEmployment ? C.green : C.red }}>{finalEmployment ? "加入" : "非加入"}</strong></div>
                <div style={{ fontSize: 12, color: C.gray }}>特定適用: {isTokutei ? "該当" : "非該当"}</div>
                <div style={{ fontSize: 12, color: C.gray, display: "flex", alignItems: "center", gap: 4, position: "relative" }}>
                  8.8万判定額: <strong style={{ color: C.navy }}>{judgmentSalary.toLocaleString()}円</strong>
                  <span
                    onClick={() => setShowJudgmentInfo((v) => !v)}
                    style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", width: 16, height: 16, borderRadius: "50%", background: C.navy, color: C.white, fontSize: 11, fontWeight: 700 }}
                    title="この判定額について"
                  >
                    i
                  </span>
                  {showJudgmentInfo && (
                    <div style={{ position: "absolute", top: 22, left: 0, zIndex: 10, width: 320, padding: "12px 14px", background: C.white, border: `1px solid ${C.gold}`, borderRadius: 8, boxShadow: "0 4px 16px rgba(0,0,0,0.15)", fontSize: 12, color: "#444", lineHeight: 1.7 }}>
                      <div style={{ fontWeight: 700, color: C.navy, marginBottom: 6 }}>社会保険の8.8万円判定について</div>
                      <div>判定額には<strong>基本給＋その他手当</strong>が含まれます。</div>
                      <div style={{ marginTop: 6 }}>法令上、次は判定額から<strong>除きます</strong>：通勤手当／固定残業・割増賃金／賞与・臨時の賃金／家族手当・精皆勤手当。</div>
                      <div style={{ marginTop: 6, color: C.gray }}>家族手当・精皆勤手当を「その他手当」に入れている場合は判定額が高めに出ます。実態と違うときは下の「判定結果を手動で変更する」で調整してください。</div>
                      <div style={{ marginTop: 8, textAlign: "right" }}>
                        <button type="button" onClick={() => setShowJudgmentInfo(false)} style={{ fontSize: 11, color: C.navy, background: C.pale, border: "none", borderRadius: 4, padding: "2px 10px", cursor: "pointer" }}>閉じる</button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              {company?.defaultWeeklyHours && company.defaultWeeklyHours !== 40 && (
                <div style={{ fontSize: 11, color: "#b26a00", background: "#fff8e1", borderRadius: 4, padding: "6px 10px", marginBottom: 8 }}>
                  この会社の通常週所定は{company.defaultWeeklyHours}時間です。社会保険の4分の3基準は{(company.defaultWeeklyHours * 0.75).toFixed(2).replace(/\.00$/, "")}時間で判定しています。
                </div>
              )}
              <CheckField label="厚生年金基金に加入" checked={form.pensionFund} onChange={(v) => f("pensionFund", v)} />
              <CheckField label="判定結果を手動で変更する" checked={form.socialInsuranceOverride} onChange={(v) => { f("socialInsuranceOverride", v); f("employmentInsuranceOverride", v); }} />
              {form.socialInsuranceOverride && (
                <div style={{ display: "flex", gap: 16, marginTop: 8 }}>
                  <CheckField label="社会保険 加入" checked={form.socialInsuranceManual} onChange={(v) => f("socialInsuranceManual", v)} />
                  <CheckField label="雇用保険 加入" checked={form.employmentInsuranceManual} onChange={(v) => f("employmentInsuranceManual", v)} />
                </div>
              )}
              <div style={{ marginTop: 12 }}>
                <TextareaField
                  label="社会保険加入の記載（自由記載・空欄なら「イ厚生年金、ロ健康保険」）"
                  value={form.socialInsuranceCustomText}
                  onChange={(v) => f("socialInsuranceCustomText", v)}
                  placeholder="例：イ 国民年金、ロ 建設国保"
                  rows={2}
                />
              </div>
            </div>
            <div style={{ borderTop: `1px solid ${C.light}`, paddingTop: 14, marginTop: 4 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.navy, marginBottom: 10 }}>退職に関する事項</div>
              <div style={{ display: "flex", gap: 16 }}>
                <FormField label="定年年齢（自由記載）" value={form.retirementAge} onChange={(v) => f("retirementAge", v)} placeholder="例：60、65" />
                <FormField label="自己都合退職の届出（自由記載・単位込み）" value={form.retirementNoticeDays} onChange={(v) => f("retirementNoticeDays", v)} placeholder="例：30日、2か月" />
              </div>
            </div>
            <FormField label="就業規則の保管場所（空欄なら会社設定を使用）" value={form.workRulesLocation} onChange={(v) => f("workRulesLocation", v)} placeholder={company?.workRulesLocation || "例：事務所内掲示"} />
            <CheckField label="被扶養者認定に関する補足を備考に追記" checked={form.dependentCertNote} onChange={(v) => f("dependentCertNote", v)} />
            {form.dependentCertNote && (
              <div style={{ padding: "8px 12px", background: "#fffbe6", borderRadius: 6, fontSize: 12, color: "#555", lineHeight: 1.6 }}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>備考に以下が自動追記されます：</div>
                <div>【被扶養者認定に関する補足】</div>
                <div>本契約における年間収入の見込みは…基準額未満となるよう設定している。</div>
                <div>※ 年間収入見込み額（概算）が自動計算されます</div>
              </div>
            )}
            <FormField label="備考" value={form.remarks} onChange={(v) => f("remarks", v)} />
            <div style={{ borderTop: `1px solid ${C.light}`, paddingTop: 14, marginTop: 4 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.navy, marginBottom: 4 }}>説明窓口（通常の労働者との待遇の相違の内容・理由等）</div>
              <div style={{ fontSize: 11, color: C.gray, marginBottom: 10 }}>※ 会社設定の内容が初期値として入ります。3欄とも空欄なら通知書に記載されません。</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <FormField label="部署名" value={form.explanationDept} onChange={(v) => f("explanationDept", v)} placeholder={company?.explanationDept || "例：総務部"} />
                <FormField label="担当者職氏名" value={form.explanationPerson} onChange={(v) => f("explanationPerson", v)} placeholder={company?.explanationPerson || "例：部長　山田太郎"} />
                <FormField label="連絡先" value={form.explanationContact} onChange={(v) => f("explanationContact", v)} placeholder={company?.explanationContact || "例：TEL 03-0000-0000"} />
              </div>
            </div>
            <div style={{ borderTop: `1px solid ${C.light}`, paddingTop: 14, marginTop: 4 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.navy, marginBottom: 4 }}>相談窓口（雇用管理の改善等に関する事項）</div>
              <div style={{ fontSize: 11, color: C.gray, marginBottom: 10 }}>※ 会社設定の内容が初期値として入ります。3欄とも空欄なら通知書に記載されません。説明窓口と同じ内容なら通知書では「同上」と記載されます。</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <FormField label="部署名" value={form.consultationDept} onChange={(v) => f("consultationDept", v)} placeholder={company?.consultationDept || "例：総務部"} />
                <FormField label="担当者職氏名" value={form.consultationPerson} onChange={(v) => f("consultationPerson", v)} placeholder={company?.consultationPerson || "例：部長　山田太郎"} />
                <FormField label="連絡先" value={form.consultationContact} onChange={(v) => f("consultationContact", v)} placeholder={company?.consultationContact || "例：TEL 03-0000-0000"} />
              </div>
            </div>
          </div>
        )}

        {/* STEP5: 確認 */}
        {step === 5 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: C.navy, marginBottom: 4 }}>入力内容の確認</div>
            <ConfirmRow label="従業員" value={employee.name} />
            <ConfirmRow label="部署" value={department?.name || "-"} />
            <ConfirmRow label="書類種別" value={documentTypeLabel(documentType)} />
            <ConfirmRow label="雇用形態" value={form.employmentType} />
            <ConfirmRow label="契約開始日" value={`令和${form.contractStartYear}年${form.contractStartMonth}月${form.contractStartDay}日`} />
            <ConfirmRow label="契約期間" value={form.isYuki ? `〜令和${form.contractEndYear}年${form.contractEndMonth}月${form.contractEndDay}日` : "期間の定めなし"} />
            <ConfirmRow label="就業場所" value={form.workplaceInitial} />
            <ConfirmRow label="業務内容" value={form.jobContentInitial} />
            <ConfirmRow label="勤務時間" value={`${form.startHour}:${form.startMinute}〜${form.endHour}:${form.endMinute}`} />
            <ConfirmRow label="週所定労働" value={`${form.weeklyHoursUnder ? `${form.weeklyHoursUnder}時間未満` : `${form.weeklyHours}${form.weeklyHoursMax ? `〜${form.weeklyHoursMax}` : ""}時間`} / ${form.weeklyDays}${form.weeklyDaysMax ? `〜${form.weeklyDaysMax}` : ""}日`} />
            <ConfirmRow label="休日" value={form.holidayType === "固定" ? `毎週${form.holidayFixedDays.join("・")}曜日` : form.holidayType === "自由記載" ? form.holidayNote : "シフトによる休日"} />
            <ConfirmRow label="慶弔休暇" value={form.condolenceLeaveType === "なし" ? "設けない" : form.condolenceLeaveType} />
            <ConfirmRow label="賃金" value={form.salaryType === "monthly" ? `月給 ${form.basicSalary.toLocaleString()}円` : `時給 ${form.hourlyWage.toLocaleString()}円`} />
            {form.commuteAllowance > 0 && (
              <ConfirmRow label="通勤手当" value={form.commuteAllowanceType === "teiki" ? `${form.commutePassMonths || "◯"}ヶ月分定期代 ${form.commuteAllowance.toLocaleString()}円（${form.commutePassMonths || "◯"}ヶ月毎に支給）` : `${form.commuteAllowance.toLocaleString()}円／${form.commuteAllowanceType === "daily" ? "日" : "月"}`} />
            )}
            {form.salaryType === "monthly" && form.commuteAllowanceType !== "daily" && (
              <ConfirmRow label="総支給額" value={`${form.totalSalary.toLocaleString()}円${form.commuteAllowanceType === "teiki" && form.commuteAllowance > 0 ? "（通勤手当を除く）" : ""}`} />
            )}
            <ConfirmRow label="社会保険" value={finalSocial ? "加入" : "非加入"} color={finalSocial ? C.green : C.red} />
            <ConfirmRow label="雇用保険" value={finalEmployment ? "加入" : "非加入"} color={finalEmployment ? C.green : C.red} />
          </div>
        )}

        {/* ナビゲーション */}
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 24 }}>
          <button onClick={() => (step === 1 ? onClose() : setStep(step - 1))} style={{ padding: "8px 20px", fontSize: 13, color: C.gray, background: C.cream, border: "none", borderRadius: 6, cursor: "pointer" }}>
            {step === 1 ? "キャンセル" : "戻る"}
          </button>
          {step < 5 ? (
            <button onClick={() => setStep(step + 1)} style={{ padding: "8px 20px", fontSize: 13, fontWeight: 600, color: C.white, background: C.navy, border: "none", borderRadius: 6, cursor: "pointer" }}>
              次へ
            </button>
          ) : (
            <button onClick={handleSave} disabled={saving} style={{ padding: "8px 24px", fontSize: 13, fontWeight: 600, color: C.white, background: saving ? C.gray : C.green, border: "none", borderRadius: 6, cursor: saving ? "default" : "pointer" }}>
              {saving ? "保存中..." : isEdit ? "更新してプレビュー" : "保存してプレビュー"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ConfirmRow({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div style={{ display: "flex", borderBottom: `1px solid ${C.light}`, padding: "6px 0" }}>
      <div style={{ width: 120, fontSize: 12, fontWeight: 600, color: C.gray }}>{label}</div>
      <div style={{ flex: 1, fontSize: 13, color: color || C.navy }}>{value || "-"}</div>
    </div>
  );
}
