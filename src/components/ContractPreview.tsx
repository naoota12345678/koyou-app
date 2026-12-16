"use client";

import { useRef, useState, useEffect, useLayoutEffect, useCallback } from "react";
import { C, Company, Contract, Employee, resolveCondolenceLeaveType } from "@/lib/types";

type Props = {
  contract: Contract;
  employee: Employee;
  company: Company | null;
  onClose: () => void;
  autoPdf?: boolean;
};

// A4 の幅（96dpi の px）と縦横比
const A4_WIDTH = 794;
const A4_RATIO = 297 / 210;

const isKoyouType = (type: string) => type === "koyou_muki" || type === "koyou_yuki";

export default function ContractPreview({ contract, employee, company, onClose, autoPdf }: Props) {
  const printRef = useRef<HTMLDivElement>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [sheetWidth, setSheetWidth] = useState(A4_WIDTH);
  const isKoyou = isKoyouType(contract.documentType);
  const isYuki = contract.isYuki;
  const title = isKoyou ? "雇用契約書" : "労働条件通知書";

  // 内容が A4 1枚より縦長になるときは、全体が A4 の縦横比に収まる最小の幅まで用紙を横に広げる。
  // （幅を固定したまま縮小すると、左右が余って縦に細長く印刷されるため）
  useLayoutEffect(() => {
    const el = printRef.current;
    if (!el) return;
    el.style.minHeight = "0";
    const fits = (w: number) => {
      el.style.width = `${w}px`;
      return el.offsetHeight <= w * A4_RATIO;
    };
    let width = A4_WIDTH;
    if (!fits(width)) {
      let low = A4_WIDTH;
      let high = A4_WIDTH * 2;
      while (!fits(high)) { low = high; high *= 2; }
      while (high - low > 1) {
        const mid = Math.floor((low + high) / 2);
        if (fits(mid)) high = mid; else low = mid;
      }
      width = high;
    }
    el.style.width = `${width}px`;
    el.style.minHeight = `${Math.floor(width * A4_RATIO)}px`;
    setSheetWidth(width);
  }, [contract, employee, company]);

  const handlePdf = useCallback(async () => {
    if (!printRef.current) return;
    setPdfLoading(true);
    // Tailwind の img { display: block } があると html2canvas が文字の基準線を誤り、文字が下にずれる
    const baselineFix = document.createElement("style");
    baselineFix.textContent = "body > div > img { display: inline !important; }";
    document.head.appendChild(baselineFix);
    try {
      const html2canvas = (await import("html2canvas")).default;
      const jsPDF = (await import("jspdf")).default;
      const canvas = await html2canvas(printRef.current, { scale: 2, useCORS: true, backgroundColor: "#fff" });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = pdf.internal.pageSize.getHeight();
      const ratioW = pdfW / canvas.width;
      const ratioH = pdfH / canvas.height;
      const ratio = Math.min(ratioW, ratioH);
      const imgW = canvas.width * ratio;
      const imgH = canvas.height * ratio;
      const xOffset = (pdfW - imgW) / 2;
      const yOffset = (pdfH - imgH) / 2;
      pdf.addImage(imgData, "PNG", xOffset, yOffset, imgW, imgH);
      pdf.save(`${title}_${employee.name}.pdf`);
    } catch (e) {
      console.error("PDF生成エラー:", e);
      alert("PDF生成に失敗しました");
    } finally {
      baselineFix.remove();
      setPdfLoading(false);
    }
  }, [title, employee.name]);

  useEffect(() => {
    if (autoPdf) {
      const timer = setTimeout(() => handlePdf(), 500);
      return () => clearTimeout(timer);
    }
  }, [autoPdf, handlePdf]);

  const companyName = company?.name || "";
  const companyAddress = company?.address || "";
  const companyRep = company?.representative || "";
  const companyRepTitle = company?.representativeTitle || "代表取締役";
  const workRulesLocation = contract.workRulesLocation || company?.workRulesLocation || "";
  const retirementAge = contract.retirementAge || "60";
  const retirementNoticeDays = contract.retirementNoticeDays || "30日";
  const condolenceLeaveType = resolveCondolenceLeaveType(contract);
  const consultationDept = contract.consultationDept || company?.consultationDept || "";
  const consultationPerson = contract.consultationPerson || company?.consultationPerson || "";
  const consultationContact = contract.consultationContact || company?.consultationContact || "";
  const hasConsultation = !!(consultationDept || consultationPerson || consultationContact);
  const explanationDept = contract.explanationDept || company?.explanationDept || "";
  const explanationPerson = contract.explanationPerson || company?.explanationPerson || "";
  const explanationContact = contract.explanationContact || company?.explanationContact || "";
  const hasExplanation = !!(explanationDept || explanationPerson || explanationContact);
  // 説明窓口と相談窓口が同じなら相談窓口は「同上」（厚労省モデル様式 記載要領12）
  const consultationSameAsExplanation = hasExplanation
    && consultationDept === explanationDept
    && consultationPerson === explanationPerson
    && consultationContact === explanationContact;

  // 表セルスタイル
  const thStyle: React.CSSProperties = {
    width: 100, padding: "3px 10px", fontSize: 12, fontWeight: 600,
    background: "#f8f6f3", borderBottom: "1px solid #333",
    borderRight: "1px solid #333", verticalAlign: "top", color: "#333",
    whiteSpace: "nowrap",
  };
  const tdStyle: React.CSSProperties = {
    padding: "3px 10px", borderBottom: "1px solid #333",
    verticalAlign: "top", fontSize: 12, lineHeight: 1.5,
  };
  const markStyle: React.CSSProperties = {
    fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 2,
  };

  // 署名欄の日付は従業員本人が手書きするため空欄にする
  const signBlank: React.CSSProperties = { display: "inline-block", width: 36 };

  // ○ で選択表示
  const sel = (val: string, options: string[]) =>
    options.map((o) => (o === val ? <span key={o} style={markStyle}>〇{o}</span> : <span key={o}>{o}</span>)).reduce<React.ReactNode[]>((a, b, i) => i === 0 ? [b] : [...a, "・", b], []);

  const yesNo = (v: boolean) => v ? <span style={markStyle}>有</span> : <span style={markStyle}>無</span>;

  return (
    <div
      style={{
        position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
        display: "flex", alignItems: "flex-start", justifyContent: "center",
        zIndex: 2000, overflow: "auto", padding: "40px 20px",
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{ position: "relative", width: "100%", maxWidth: sheetWidth }}>
        {/* 操作バー */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginBottom: 12 }}>
          <button
            onClick={handlePdf}
            disabled={pdfLoading}
            style={{
              padding: "8px 24px", fontSize: 13, fontWeight: 600,
              color: C.white, background: pdfLoading ? C.gray : C.green,
              border: "none", borderRadius: 6, cursor: "pointer",
              boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
            }}
          >
            {pdfLoading ? "PDF生成中..." : "PDF出力"}
          </button>
          <button
            onClick={onClose}
            style={{
              padding: "8px 24px", fontSize: 13, fontWeight: 600,
              color: C.white, background: C.navy,
              border: "none", borderRadius: 6, cursor: "pointer",
              boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
            }}
          >
            閉じる
          </button>
        </div>

        {/* A4 用紙風 */}
        <div ref={printRef} style={{
          background: "#fff", padding: "40px 48px",
          width: sheetWidth, minHeight: Math.floor(sheetWidth * A4_RATIO), boxSizing: "border-box",
          boxShadow: "0 4px 24px rgba(0,0,0,0.15)",
          fontFamily: "'Yu Mincho', 'Hiragino Mincho ProN', 'MS PMincho', serif",
          color: "#1a1a1a", lineHeight: 1.5, fontSize: 12,
          // 連続する全角カッコの詰めを無効化（PDF化で「（」「〔」が隣の文字と重なって消えるため）
          ...({ textSpacingTrim: "space-all" } as React.CSSProperties),
        }}>

          {/* タイトル */}
          <h1 style={{ textAlign: "center", fontSize: 22, fontWeight: 700, letterSpacing: 12, marginBottom: 8 }}>
            {title}
          </h1>

          {/* 日付 右寄せ */}
          <div style={{ textAlign: "right", fontSize: 13, marginBottom: 8 }}>
            令和{contract.issueDateYear}年{contract.issueDateMonth}月{contract.issueDateDay}日
          </div>

          {/* ヘッダー: 氏名殿（左）+ 事業所情報（右）同じ高さ */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 2, fontSize: 13 }}>
            <div>氏名　<span style={{ fontWeight: 600 }}>{employee.name}</span>　殿</div>
            <div style={{ textAlign: "right" }}>所在地　{companyAddress}</div>
          </div>
          <div style={{ textAlign: "right", fontSize: 13, marginBottom: 2 }}>
            名　称　{companyName}
          </div>

          {/* 雇用契約書: 代表取締役 + 印 右寄せ / 労働条件通知書: 代表取締役 右寄せ */}
          {isKoyou ? (
            <div style={{ textAlign: "right", fontSize: 13, marginBottom: 8 }}>
              {companyRepTitle}　{companyRep}　㊞
            </div>
          ) : (
            <div style={{ textAlign: "right", fontSize: 13, marginBottom: 8 }}>
              {companyRepTitle}　{companyRep}
            </div>
          )}

          <div style={{ fontSize: 13, marginBottom: 8 }}>雇用条件は次のとおりとします。</div>

          {/* 本文テーブル */}
          <table style={{ width: "100%", borderCollapse: "collapse", border: "2px solid #333", tableLayout: "fixed" }}>
            <colgroup>
              <col style={{ width: 100 }} />
              <col />
            </colgroup>
            <tbody>

              {/* 契約期間 */}
              <tr>
                <td style={thStyle}>契約期間</td>
                <td style={tdStyle}>
                  {isYuki ? (
                    <>
                      <div>期間の定めあり（令和{contract.contractStartYear}年{contract.contractStartMonth}月{contract.contractStartDay}日　～　令和{contract.contractEndYear}年{contract.contractEndMonth}月{contract.contractEndDay}日）</div>
                      <div style={{ marginTop: 4 }}>１　契約の更新の有無</div>
                      <div>［　{(() => { const map: Record<string, string> = { "自動更新": "自動的に更新する", "更新あり": "更新の場合あり", "更新なし": "契約の更新は無", "その他": "その他" }; const labels = ["自動的に更新する", "更新の場合あり", "契約の更新は無", "その他"]; const matched = map[contract.renewalType] || contract.renewalType; return sel(matched, labels); })()}　］</div>
                      <div style={{ marginTop: 4 }}>２　契約の更新は次により判断する</div>
                      <div>・契約期間満了時の業務量　・勤務成績、態度　・能力　・会社の経営状況</div>
                      <div>・従事している業務の進捗状況　・その他（　　　）</div>
                      <div style={{ marginTop: 4 }}>３　更新上限の有無（{contract.renewalLimitType === "無" || !contract.renewalLimitType ? <span style={markStyle}>無</span> : "無"}・{contract.renewalLimitType && contract.renewalLimitType !== "無" ? <span style={markStyle}>有</span> : "有"}（更新　{contract.renewalLimitType === "回数" ? <span style={markStyle}>{contract.renewalLimitCount}</span> : "　"}回まで／通算契約期間　{contract.renewalLimitType === "期間" ? <span style={markStyle}>{contract.renewalLimitYears}</span> : "　"}年まで））</div>
                      <div style={{ marginTop: 4 }}>【労働契約法に定める同一の企業との間での通算契約期間が５年を超える有期労働契約の締結の場合】</div>
                      <div>本契約期間中に会社に対して期間の定めのない労働契約（無期労働契約）の締結の申込みをすることにより、本契約期間の末日の翌日から、無期労働契約での雇用に転換することができる。この場合の本契約からの労働条件の変更の有無（　{contract.conditionChangeType === "無" || !contract.conditionChangeType ? <span style={markStyle}>無</span> : "無"}　・　{contract.conditionChangeType === "有" ? <span style={markStyle}>有（別紙のとおり）</span> : "有（別紙のとおり）"}　）</div>
                    </>
                  ) : (
                    <>
                      <div>期間の定めなし（　令和{contract.contractStartYear}年{contract.contractStartMonth}月{contract.contractStartDay}日～　）</div>
                      {contract.trialPeriodMonths > 0 && (
                        <div>※但し、契約期間開始より{contract.trialPeriodMonths}か月を試用期間とする。</div>
                      )}
                    </>
                  )}
                </td>
              </tr>

              {/* 雇用形態 */}
              <tr>
                <td style={thStyle}>雇用形態</td>
                <td style={tdStyle}>
                  {sel(contract.employmentType, ["正社員", "短時間正社員", "契約社員", "パートタイマー", "嘱託"])}・その他（{contract.employmentType === "アルバイト" ? <span style={markStyle}>アルバイト</span> : "アルバイト"}）
                </td>
              </tr>

              {/* 就業の場所 */}
              <tr>
                <td style={thStyle}>就業の場所</td>
                <td style={tdStyle}>
                  <div>（雇入れ直後）{contract.workplaceInitial || ""}</div>
                  <div>（変更の範囲）{contract.workplaceRange || ""}</div>
                </td>
              </tr>

              {/* 従事する業務の内容 */}
              <tr>
                <td style={thStyle}>従事する<br />業務の内容</td>
                <td style={tdStyle}>
                  <div>（雇入れ直後）{contract.jobContentInitial || ""}</div>
                  <div>（変更の範囲）{contract.jobContentRange || ""}</div>
                </td>
              </tr>

              {/* 始業・終業の時刻及び休憩時間 */}
              <tr>
                <td style={thStyle}>始業・終業<br />の時刻及び<br />休憩時間</td>
                <td style={tdStyle}>
                  <div>１　始業・終業の時刻：（始業）{contract.startHour}時{contract.startMinute}分～（終業）{contract.endHour}時{contract.endMinute}分</div>
                  {contract.additionalShiftPatterns?.filter((sh) => sh.startHour || sh.endHour).map((sh, i) => (
                    <div key={i}>　　　　　　　　　　　（始業）{sh.startHour}時{sh.startMinute}分～（終業）{sh.endHour}時{sh.endMinute}分</div>
                  ))}
                  {(() => {
                    const sys = contract.workTimeSystem;
                    if (sys === "みなし専門型") {
                      return (
                        <div>※専門業務型裁量労働制を採用し、原則として業務遂行につき裁量を有し、会社は業務遂行にかかわる手段、時間配分について、個人の裁量にゆだねるものとする。所定労働日の労働時間は実際の終業時間にかかわらず労使協定で労働したものとみなす。</div>
                      );
                    }
                    if (sys === "みなし企画業務型") {
                      return (
                        <div>※企画業務型裁量労働制を採用し、原則として業務遂行につき裁量を有し、会社は業務遂行にかかわる手段、時間配分について、個人の裁量にゆだねるものとする。所定労働日の労働時間は実際の終業時間にかかわらず労使協定で労働したものとみなす。</div>
                      );
                    }
                    if (sys === "固定") {
                      const hDisp = contract.weeklyHoursUnder ? `${contract.weeklyHoursUnder}時間未満` : contract.weeklyHoursMax ? `${contract.weeklyHours || 40}〜${contract.weeklyHoursMax}時間` : `${contract.weeklyHours || 40}時間`;
                      const dDisp = contract.weeklyDaysMax ? `${contract.weeklyDays || 5}〜${contract.weeklyDaysMax}` : String(contract.weeklyDays || 5);
                      return (
                        <div>※上記時間内で週所定労働時間数平均{hDisp}・週所定労働日数{dDisp}日に調整を行なう</div>
                      );
                    }
                    if (sys) {
                      const labels: Record<string, string> = {
                        "変形1カ月": "1カ月単位の変形労働時間制",
                        "変形1年": "1年単位の変形労働時間制",
                        "変形1週間": "1週間単位の変形労働時間制",
                        "フレックス": "フレックスタイム制",
                        "みなし事業場外": "事業場外みなし労働時間制",
                      };
                      const label = labels[sys] || sys;
                      const hDisp2 = contract.weeklyHoursUnder ? `${contract.weeklyHoursUnder}時間未満` : contract.weeklyHoursMax ? `${contract.weeklyHours || 40}〜${contract.weeklyHoursMax}時間` : `${contract.weeklyHours || 40}時間`;
                      const dDisp2 = contract.weeklyDaysMax ? `${contract.weeklyDays || 5}〜${contract.weeklyDaysMax}` : String(contract.weeklyDays || 5);
                      const refDoc = sys === "変形1年" ? "年間カレンダーを参照" : "シフト表を参照";
                      return (
                        <div>※{label}をとるため、上記時間内で週所定労働時間数平均{hDisp2}・週所定労働日数{dDisp2}日にシフト調整を行なう（{refDoc}）。</div>
                      );
                    }
                    return null;
                  })()}
                  {contract.hasFlexibleSchedule && (
                    <div>※業務の繁閑に合わせて始業・終業の時刻を繰り上げ又は繰り下げる場合がある。</div>
                  )}
                  <div style={{ marginTop: 4 }}>２　休憩時間：{contract.breakTimeType === "カスタム" && contract.breakTimeCustom ? contract.breakTimeCustom : "労働時間6時間以上の場合45分、労働時間8時間以上の場合60分"}</div>
                </td>
              </tr>

              {/* 所定外労働の有無 */}
              <tr>
                <td style={thStyle}>所定外労働<br />の有無</td>
                <td style={tdStyle}>
                  <div>１　所定時間外労働の有無：　有</div>
                  <div>２　休日労働の有無：　有</div>
                </td>
              </tr>

              {/* 休日 */}
              <tr>
                <td style={thStyle}>休日</td>
                <td style={tdStyle}>
                  {(!contract.holidayType || contract.holidayType === "シフト") && (
                    <>定例日：シフトによる休日(週{contract.weeklyDaysMax ? Math.max(7 - contract.weeklyDaysMax, 1) : contract.weeklyDays ? Math.max(7 - contract.weeklyDays, 1) : 1}日以上)</>
                  )}
                  {contract.holidayType === "固定" && (
                    <>定例日：毎週{contract.holidayFixedDays?.length ? contract.holidayFixedDays.join("・") + "曜日" : "（未設定）"}</>
                  )}
                  {contract.holidayType === "自由記載" && (
                    <div style={{ whiteSpace: "pre-wrap" }}>{contract.holidayNote || "（未入力）"}</div>
                  )}
                </td>
              </tr>

              {/* 休暇 */}
              <tr>
                <td style={thStyle}>休暇</td>
                <td style={tdStyle}>
                  <div>１　年次有給休暇　６ヶ月継続勤務した場合：労働基準法に準ずる。</div>
                  <div>２　その他の休暇</div>
                  <div style={{ paddingLeft: "1.5em" }}>
                    有給（　{condolenceLeaveType === "有給" && <><span style={markStyle}>慶弔休暇</span>、</>}就業規則による　）
                  </div>
                  <div style={{ paddingLeft: "1.5em" }}>
                    無給（　{condolenceLeaveType === "無給" && <><span style={markStyle}>慶弔休暇</span>、</>}就業規則による　）
                  </div>
                </td>
              </tr>

              {/* 賃金 */}
              <tr>
                <td style={thStyle}>賃金</td>
                <td style={tdStyle}>
                  <div>１　基本賃金：</div>
                  <div>
                    {contract.salaryType === "monthly" && <>基本給（<span style={markStyle}>{contract.basicSalary?.toLocaleString()}</span>円）</>}
                    {contract.salaryType === "hourly" && <>時給（<span style={markStyle}>{contract.hourlyWage?.toLocaleString()}</span>円）</>}
                  </div>
                  {(contract.fixedOvertimeAmount || contract.commuteAllowance || contract.otherAllowances?.some((a: { name: string; amount: number }) => a.name && a.amount > 0)) && (
                  <div style={{ marginTop: 4 }}>２　諸手当：</div>
                  )}
                  {contract.fixedOvertimeAmount > 0 && (
                  <div>
                    イ　固定残業手当（<span style={markStyle}>{contract.fixedOvertimeAmount.toLocaleString()}</span>円／月：みなし残業代として月{contract.fixedOvertimeHours || "　"}時間分を固定支給する。）
                  </div>
                  )}
                  {contract.commuteAllowance > 0 && (
                  <div>
                    {contract.fixedOvertimeAmount > 0 ? "ロ" : "イ"}　通勤手当（{contract.commuteAllowanceType === "teiki"
                      ? <><span style={markStyle}>{contract.commutePassMonths || "◯"}</span>ヶ月分定期代　<span style={markStyle}>{contract.commuteAllowance.toLocaleString()}</span>円／<span style={markStyle}>{contract.commutePassMonths || "◯"}</span>ヶ月毎に支給</>
                      : <><span style={markStyle}>{contract.commuteAllowance.toLocaleString()}</span>円／{contract.commuteAllowanceType === "daily" ? "日" : "月"}{contract.commuteAllowanceMax ? <>　上限<span style={markStyle}>{contract.commuteAllowanceMax.toLocaleString()}</span>円／月</> : ""}</>}　）
                  </div>
                  )}
                  {contract.otherAllowances?.filter((a: { name: string; amount: number }) => a.name && a.amount > 0).map((a: { name: string; amount: number }, i: number) => {
                    const iroha = ["イ", "ロ", "ハ", "ニ", "ホ", "ヘ", "ト"];
                    const idx = (contract.fixedOvertimeAmount > 0 ? 1 : 0) + (contract.commuteAllowance > 0 ? 1 : 0) + i;
                    return <div key={i}>{iroha[idx] || ""}　{a.name}（<span style={markStyle}>{a.amount.toLocaleString()}</span>円／月）</div>;
                  })}
                  {contract.salaryType === "monthly" && contract.commuteAllowanceType !== "daily" && (
                  <div style={{ marginTop: 4 }}>
                    総支給額　<span style={markStyle}>{contract.totalSalary?.toLocaleString() || 0}</span>円{contract.commuteAllowanceType === "teiki" && contract.commuteAllowance > 0 && "（通勤手当を除く）"}
                  </div>
                  )}
                  <div style={{ marginTop: 8 }}>３　法定時間外、休日又は深夜労働に対して支払われる割増賃金率</div>
                  <div>時間外　法定超　月60時間以内：　125％　　月60時間超：　150％</div>
                  <div>休日　　法定休日：　135％　　深夜：　25％</div>
                  <div style={{ marginTop: 4 }}>４　賃金締切日：{contract.payClosingDay || "毎月末日"}、賃金支払日：{contract.paymentDay || "翌月25日"}</div>
                  <div>５　支払方法：{contract.paymentMethod || "銀行振込"}</div>
                  <div>６　賃金支払時の控除：　{contract.hasDeduction === false || contract.hasDeduction === undefined && contract.deductionItems?.length === 0 ? <span style={markStyle}>無</span> : <><span style={markStyle}>有</span>　（{(contract.deductionItems && contract.deductionItems.length > 0 ? contract.deductionItems : ["所得税", "雇用保険", "社会保険"]).join("、")}）</>}</div>
                  <div>７　昇給：　{yesNo(contract.increment)}　〔勤務成績、業績等による〕</div>
                  <div>８　賞与：　{yesNo(contract.bonus)}　〔勤務成績、業績等による〕</div>
                  <div>９　退職金：　{yesNo(contract.retirementAllowance)}　〔{contract.retirementAllowanceDetail || "　　　　　　　　　"}〕</div>
                </td>
              </tr>

              {/* 退職に関する事項 */}
              <tr>
                <td style={thStyle}>退職に関す<br />る事項</td>
                <td style={tdStyle}>
                  <div>１　定年制：　有　（{retirementAge}歳）（再雇用制度により６５歳まで）</div>
                  <div>２　自己都合退職の手続：退職する{retirementNoticeDays}以上前に届け出ること</div>
                  <div>３　解雇の事由及び手続：</div>
                </td>
              </tr>

              {/* 社会保険等の加入 */}
              <tr>
                <td style={thStyle}>社会保険等<br />の加入</td>
                <td style={tdStyle}>
                  {contract.socialInsuranceCustomText ? (
                    <div>
                      <span>・社会保険の加入：　</span>
                      <span style={{ ...markStyle, whiteSpace: "pre-wrap" }}>{contract.socialInsuranceCustomText}</span>
                    </div>
                  ) : (
                    <div>・社会保険の加入：　{contract.socialInsurance ? (
                      <>
                        <span style={markStyle}>イ　厚生年金</span>、　<span style={markStyle}>ロ　健康保険</span>
                        {contract.pensionFund && <span>、　<span style={markStyle}>ハ　厚生年金基金</span></span>}
                      </>
                    ) : <span style={markStyle}>無</span>}</div>
                  )}
                  <div>・雇用保険の適用：　{yesNo(contract.employmentInsurance)}</div>
                </td>
              </tr>

              {/* 備考 */}
              {(contract.remarks || contract.dependentCertNote) && (
                <tr>
                  <td style={thStyle}>備考</td>
                  <td style={tdStyle}>
                    {contract.remarks && <div>{contract.remarks}</div>}
                    {contract.dependentCertNote && (() => {
                      const hourly = contract.hourlyWage || 0;
                      const hours = contract.weeklyHoursUnder ? contract.weeklyHoursUnder - 1 : contract.weeklyHours || 0;
                      const commuteYear = contract.commuteAllowanceType === "teiki"
                        ? (contract.commutePassMonths ? Math.round((contract.commuteAllowance || 0) * 12 / contract.commutePassMonths) : 0)
                        : contract.commuteAllowanceType === "daily"
                        ? (contract.commuteAllowance || 0) * (contract.weeklyDays || 5) * 52
                        : (contract.commuteAllowance || 0) * 12;
                      const annualIncome = hourly * hours * 52 + commuteYear;
                      return (
                        <div style={{ marginTop: contract.remarks ? 8 : 0 }}>
                          <div style={{ fontWeight: 600 }}>【被扶養者認定に関する補足】</div>
                          <div>本契約における年間収入の見込みは、基本給および諸手当（通勤手当含む）に基づき、基準額（130万円/150万円）未満となるよう設定している。</div>
                          <div>突発的な業務対応により実際の支給額が一時的に基準額を超過する場合があるが、それは本契約の範囲外の臨時的な増減である。</div>
                          {contract.salaryType === "hourly" && (
                            <div style={{ marginTop: 4 }}>※ 年間収入見込み額（概算）：{annualIncome.toLocaleString()}円（時給 {hourly.toLocaleString()}円 × 週 {hours}時間 × 52週 ＋ 通勤手当 年 {commuteYear.toLocaleString()}円）</div>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                </tr>
              )}

              {/* 相談窓口 */}
              {(hasExplanation || hasConsultation) && (
                <tr>
                  <td style={thStyle}>相談窓口</td>
                  <td style={tdStyle}>
                    {hasExplanation && (
                      <>
                        <div>・次の窓口に対して通常の労働者との間の待遇の相違（内容・理由）等について説明を求めることができる。</div>
                        <div style={{ paddingLeft: "1.5em", display: "flex", flexWrap: "wrap", columnGap: "1.5em" }}>
                          <span>部署名（　<span style={markStyle}>{explanationDept || "　　　　"}</span>　）</span>
                          <span>担当者職氏名（　<span style={markStyle}>{explanationPerson || "　　　　"}</span>　）</span>
                          <span>連絡先（　<span style={markStyle}>{explanationContact || "　　　　"}</span>　）</span>
                        </div>
                      </>
                    )}
                    {hasConsultation && (
                      <>
                        <div style={{ marginTop: hasExplanation ? 4 : 0 }}>・雇用管理の改善等に関する事項に係る相談窓口</div>
                        {consultationSameAsExplanation ? (
                          <div style={{ paddingLeft: "1.5em" }}>同上</div>
                        ) : (
                          <>
                            <div style={{ paddingLeft: "1.5em", display: "flex", flexWrap: "wrap", columnGap: "1.5em" }}>
                              <span>部署名（　<span style={markStyle}>{consultationDept || "　　　　"}</span>　）</span>
                              <span>担当者職氏名（　<span style={markStyle}>{consultationPerson || "　　　　"}</span>　）</span>
                              <span>連絡先（　<span style={markStyle}>{consultationContact || "　　　　"}</span>　）</span>
                            </div>
                          </>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              )}

              {/* 就業規則 */}
              <tr>
                <td colSpan={2} style={{ ...tdStyle, borderBottom: "2px solid #333", fontSize: 12 }}>
                  以上のほかは、当社就業規則による。就業規則を確認できる場所や方法（{workRulesLocation || "　　　　　　"}）
                </td>
              </tr>
            </tbody>
          </table>

          {/* フッター */}
          {isKoyou ? (
            <>
              <div style={{ marginTop: 20, fontSize: 13, textAlign: "right" }}>
                上記について承諾しました。　令和<span style={signBlank} />年<span style={signBlank} />月<span style={signBlank} />日
              </div>
              <div style={{ marginTop: 20, fontSize: 13, textAlign: "right" }}>
                <span>従業員　</span>
                <span style={{ display: "inline-block", width: 300, borderBottom: "1px solid #333", paddingBottom: 4, textAlign: "left" }}>
                  氏名<span style={{ float: "right" }}>㊞</span>
                </span>
              </div>
            </>
          ) : (
            <div style={{ marginTop: 20, fontSize: 13, textAlign: "right" }}>
              令和{contract.issueDateYear}年{contract.issueDateMonth}月{contract.issueDateDay}日
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
