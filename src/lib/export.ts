import { EVENT_ASSETS } from "@/config/event";
import type { AppState } from "@/types";
import { assignmentByTeam, domainStats, isComplete, progress, sortedTeams } from "./logic";

const stamp = () => new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "ideathon";

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- CSV ---------- */

export function csvEscape(v: unknown): string {
  const s = v == null ? "" : String(v);
  let safe = s;
  if (/^[=+\-@]/.test(safe)) safe = `'${safe}`; // spreadsheet formula injection guard
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
export const toCsv = (rows: unknown[][]) =>
  "\uFEFF" + rows.map((r) => r.map(csvEscape).join(",")).join("\r\n");

export function domainRows(s: AppState) {
  return domainStats(s)
    .filter((d) => d.domain.active)
    .map((d, i) => ({
      no: i + 1,
      domain: d.domain.name,
      description: d.domain.description,
      teams: d.assigned.map((a) => ({ name: a.teamLabel, reg: a.teamRegistrationId })),
      status: d.status,
    }));
}

export function teamRows(s: AppState) {
  const asg = assignmentByTeam(s);
  const domName = new Map(s.domains.map((d) => [d.id, d.name]));
  return sortedTeams(s).map((t) => {
    const a = asg.get(t.id);
    return {
      reg: t.registrationId,
      name: t.name,
      leader: t.members[0]?.name ?? "",
      size: t.members.length,
      domain: a ? (domName.get(a.domainId) ?? a.domainLabel) : "",
      assignedAt: a?.confirmedAt ?? "",
    };
  });
}

export function exportDomainCsv(s: AppState) {
  const rows: unknown[][] = [
    [
      "Domain No",
      "Domain",
      "Description",
      "Team 1",
      "Team 1 Reg ID",
      "Team 2",
      "Team 2 Reg ID",
      "Status",
    ],
  ];
  for (const d of domainRows(s))
    rows.push([
      d.no,
      d.domain,
      d.description,
      d.teams[0]?.name,
      d.teams[0]?.reg,
      d.teams[1]?.name,
      d.teams[1]?.reg,
      d.status,
    ]);
  download(
    new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }),
    `${slug(s.config.eventName)}-domains-${stamp()}.csv`,
  );
}

export function exportTeamCsv(s: AppState) {
  const rows: unknown[][] = [
    ["Registration ID", "Team", "Leader", "Team Size", "Domain", "Assigned At"],
  ];
  for (const t of teamRows(s)) rows.push([t.reg, t.name, t.leader, t.size, t.domain, t.assignedAt]);
  download(
    new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }),
    `${slug(s.config.eventName)}-teams-${stamp()}.csv`,
  );
}

export function exportRegistrationCsv(s: AppState) {
  const rows: unknown[][] = [
    [
      "Registration ID",
      "Team",
      "Registered At",
      "Leader Phone",
      "Member #",
      "Role",
      "Name",
      "Email",
    ],
  ];
  for (const t of sortedTeams(s))
    t.members.forEach((m, i) =>
      rows.push([
        t.registrationId,
        t.name,
        t.createdAt,
        t.leaderPhone,
        i + 1,
        m.isLeader ? "Leader" : "Member",
        m.name,
        m.email,
      ]),
    );
  download(
    new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }),
    `${slug(s.config.eventName)}-registrations-${stamp()}.csv`,
  );
}

export function exportPreliminaryCsv(s: AppState) {
  const asg = assignmentByTeam(s);
  const domName = new Map(s.domains.map((d) => [d.id, d.name]));
  const rows: unknown[][] = [
    [
      "Registration ID",
      "Team Name",
      "Allocated Domain",
      "PPT Submission Status",
      "PPT Link",
      "Leader Name",
      "Leader Phone",
      "Leader Email",
      "Team Size",
      "All Members (Name, Branch, Year, Email)",
      "Registered At",
    ],
  ];

  for (const t of sortedTeams(s)) {
    const a = asg.get(t.id);
    const domain = a ? (domName.get(a.domainId) ?? a.domainLabel) : "Unassigned";
    const pptStatus = t.pptLink ? "Submitted" : "Pending";
    const pptLink = t.pptLink || "";
    const leader = t.members[0];
    const membersDetail = t.members
      .map((m) => `${m.name} (${m.branch}, ${m.academicYear}, ${m.email})`)
      .join(" | ");

    rows.push([
      t.registrationId,
      t.name,
      domain,
      pptStatus,
      pptLink,
      leader?.name || "",
      t.leaderPhone,
      leader?.email || "",
      t.members.length,
      membersDetail,
      t.createdAt,
    ]);
  }

  download(
    new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }),
    `${slug(s.config.eventName)}-preliminary-teams-${stamp()}.csv`,
  );
}

export function exportFinaleCsv(s: AppState) {
  const asg = assignmentByTeam(s);
  const domName = new Map(s.domains.map((d) => [d.id, d.name]));
  const rows: unknown[][] = [
    [
      "Domain",
      "Finalist Slot",
      "Registration ID",
      "Team Name",
      "PPT Link",
      "Leader Name",
      "Leader Phone",
      "Leader Email",
      "Team Size",
      "All Members (Name, Branch, Year, Email)",
      "Selected For Finale At",
    ],
  ];

  // Group finalists by domain
  for (const dom of s.domains.filter((d) => d.active)) {
    const finalists = s.teams.filter((t) => {
      if (!t.isFinalist) return false;
      const a = asg.get(t.id);
      return a?.domainId === dom.id;
    });

    finalists.forEach((t, idx) => {
      const leader = t.members[0];
      const membersDetail = t.members
        .map((m) => `${m.name} (${m.branch}, ${m.academicYear}, ${m.email})`)
        .join(" | ");

      rows.push([
        dom.name,
        `Finalist ${idx + 1}`,
        t.registrationId,
        t.name,
        t.pptLink || "",
        leader?.name || "",
        t.leaderPhone,
        leader?.email || "",
        t.members.length,
        membersDetail,
        t.selectedForFinaleAt || "",
      ]);
    });
  }

  download(
    new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }),
    `${slug(s.config.eventName)}-finale-finalists-${stamp()}.csv`,
  );
}

export function exportBackup(s: AppState) {
  const payload = { kind: "ideathon-backup", exportedAt: new Date().toISOString(), data: s };
  download(
    new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
    `${slug(s.config.eventName)}-backup-${stamp()}.json`,
  );
}

/* ---------- shared doc helpers ---------- */

async function imageDataUrl(url: string): Promise<{ data: string; w: number; h: number } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const data = await new Promise<string>((ok, err) => {
      const r = new FileReader();
      r.onload = () => ok(r.result as string);
      r.onerror = err;
      r.readAsDataURL(blob);
    });
    const dims = await new Promise<{ w: number; h: number }>((ok) => {
      const img = new Image();
      img.onload = () => ok({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => ok({ w: 1, h: 1 });
      img.src = data;
    });
    return { data, ...dims };
  } catch {
    return null;
  }
}

function heading(s: AppState) {
  const final = isComplete(s);
  return {
    final,
    title: `${s.config.eventName} — Domain Allocation ${final ? "Results" : "(Provisional)"}`,
    sub: [s.config.parentEventName, s.config.organiserName].filter(Boolean).join(" · "),
  };
}

/* ---------- PDF ---------- */

/** Generate preliminary round PDF with all teams per domain */
export async function exportPreliminaryPdf(s: AppState) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 48;
  const p = progress(s);
  let y = M;

  const logo = await imageDataUrl(EVENT_ASSETS.logo);
  if (logo) {
    const h = 44;
    const w = (logo.w / logo.h) * h;
    doc.addImage(logo.data, "PNG", M, y, w, h);
    y += h + 18;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(30, 20, 20);
  doc.text(`${s.config.eventName} — Preliminary Round Allocation`, M, y, { maxWidth: W - 2 * M });
  y += 22;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(90, 70, 60);
  doc.text([s.config.parentEventName, s.config.organiserName].filter(Boolean).join(" · "), M, y);
  y += 14;
  doc.text(`Generated ${new Date().toLocaleString()}`, M, y);
  y += 20;

  doc.setTextColor(30, 20, 20);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(
    `Teams: ${p.totalTeams}    Domains: ${p.totalDomains}    Confirmed assignments: ${p.confirmed}`,
    M,
    y,
  );
  y += 18;

  const ink: [number, number, number] = [30, 20, 20];
  const red: [number, number, number] = [205, 30, 35];

  // Preliminary: Show domain and ALL allocated teams
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M, bottom: 50 },
    head: [["#", "Domain", "Allocated Teams"]],
    body: domainRows(s).map((d) => [
      d.no,
      d.domain + (d.description ? `\n${d.description}` : ""),
      d.teams.length > 0
        ? d.teams.map((t) => `${t.name} (${t.reg})`).join("\n")
        : "No teams allocated",
    ]),
    headStyles: { fillColor: red, textColor: [255, 248, 230], fontStyle: "bold" },
    styles: { fontSize: 9, cellPadding: 6, lineColor: ink, lineWidth: 0.5 },
    alternateRowStyles: { fillColor: [252, 245, 228] },
    columnStyles: {
      0: { cellWidth: 26 },
      1: { cellWidth: 140 },
      2: { cellWidth: "auto" },
    },
  });

  doc.addPage();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Team-wise allocation", M, M + 10);
  autoTable(doc, {
    startY: M + 24,
    margin: { left: M, right: M, bottom: 50 },
    head: [["Reg ID", "Team", "Leader", "Size", "Domain"]],
    body: teamRows(s).map((t) => [t.reg, t.name, t.leader, t.size, t.domain || "Unassigned"]),
    headStyles: { fillColor: ink, textColor: [255, 220, 90], fontStyle: "bold" },
    styles: { fontSize: 9.5, cellPadding: 5, lineColor: ink, lineWidth: 0.5 },
    alternateRowStyles: { fillColor: [252, 245, 228] },
  });

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8.5);
    doc.setTextColor(110, 90, 80);
    doc.setFont("helvetica", "normal");
    const h = doc.internal.pageSize.getHeight();
    doc.text(`${s.config.eventName} · ${s.config.parentEventName} · Preliminary Round`, M, h - 24);
    doc.text(`Page ${i} of ${pages}`, W - M, h - 24, { align: "right" });
  }
  doc.save(`${slug(s.config.eventName)}-preliminary-allocation-${stamp()}.pdf`);
}

/** Generate finale round PDF with only 2 finalists per domain */
export async function exportFinalePdf(s: AppState) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 48;
  const p = progress(s);
  let y = M;

  const logo = await imageDataUrl(EVENT_ASSETS.logo);
  if (logo) {
    const h = 44;
    const w = (logo.w / logo.h) * h;
    doc.addImage(logo.data, "PNG", M, y, w, h);
    y += h + 18;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(30, 20, 20);
  doc.text(`${s.config.eventName} — Grand Finale Teams`, M, y, { maxWidth: W - 2 * M });
  y += 22;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(90, 70, 60);
  doc.text([s.config.parentEventName, s.config.organiserName].filter(Boolean).join(" · "), M, y);
  y += 14;
  doc.text(`Generated ${new Date().toLocaleString()}`, M, y);
  y += 20;

  // Get only finalists
  const finalists = s.teams.filter((t) => t.isFinalist);
  const finalistsCount = finalists.length;

  doc.setTextColor(30, 20, 20);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(
    `Selected Finalists: ${finalistsCount}    Domains: ${p.totalDomains}    (2 teams per domain)`,
    M,
    y,
  );
  y += 18;

  const ink: [number, number, number] = [30, 20, 20];
  const red: [number, number, number] = [205, 30, 35];

  // Finale: Show only 2 finalists per domain
  const finaleRows = domainRows(s).map((d) => {
    // Filter to only show finalist teams
    const finalistTeams = d.teams.filter((t) => {
      const team = s.teams.find((tm) => tm.registrationId === t.reg);
      return team?.isFinalist;
    });

    return [
      d.no,
      d.domain + (d.description ? `\n${d.description}` : ""),
      finalistTeams[0] ? `${finalistTeams[0].name}\n${finalistTeams[0].reg}` : "—",
      finalistTeams[1] ? `${finalistTeams[1].name}\n${finalistTeams[1].reg}` : "—",
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M, bottom: 50 },
    head: [["#", "Domain", "Finalist 1", "Finalist 2"]],
    body: finaleRows,
    headStyles: { fillColor: red, textColor: [255, 248, 230], fontStyle: "bold" },
    styles: { fontSize: 9.5, cellPadding: 6, lineColor: ink, lineWidth: 0.5 },
    alternateRowStyles: { fillColor: [252, 245, 228] },
    columnStyles: { 0: { cellWidth: 26 } },
  });

  doc.addPage();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Finalist Teams Details", M, M + 10);
  autoTable(doc, {
    startY: M + 24,
    margin: { left: M, right: M, bottom: 50 },
    head: [["Reg ID", "Team", "Leader", "Size", "Domain"]],
    body: teamRows(s)
      .filter((t) => {
        const team = s.teams.find((tm) => tm.registrationId === t.reg);
        return team?.isFinalist;
      })
      .map((t) => [t.reg, t.name, t.leader, t.size, t.domain || "Unassigned"]),
    headStyles: { fillColor: ink, textColor: [255, 220, 90], fontStyle: "bold" },
    styles: { fontSize: 9.5, cellPadding: 5, lineColor: ink, lineWidth: 0.5 },
    alternateRowStyles: { fillColor: [252, 245, 228] },
  });

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8.5);
    doc.setTextColor(110, 90, 80);
    doc.setFont("helvetica", "normal");
    const h = doc.internal.pageSize.getHeight();
    doc.text(`${s.config.eventName} · ${s.config.parentEventName} · Grand Finale`, M, h - 24);
    doc.text(`Page ${i} of ${pages}`, W - M, h - 24, { align: "right" });
  }
  doc.save(`${slug(s.config.eventName)}-finale-teams-${stamp()}.pdf`);
}

/** @deprecated Use exportPreliminaryPdf or exportFinalePdf instead */
export async function exportPdf(s: AppState) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 48;
  const { final, title, sub } = heading(s);
  const p = progress(s);
  let y = M;

  const logo = await imageDataUrl(EVENT_ASSETS.logo);
  if (logo) {
    const h = 44;
    const w = (logo.w / logo.h) * h;
    doc.addImage(logo.data, "PNG", M, y, w, h);
    y += h + 18;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(30, 20, 20);
  doc.text(title, M, y, { maxWidth: W - 2 * M });
  y += 22;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(90, 70, 60);
  doc.text(sub, M, y);
  y += 14;
  doc.text(`Generated ${new Date().toLocaleString()}`, M, y);
  y += 20;

  if (!final) {
    doc.setFillColor(255, 236, 160);
    doc.rect(M, y, W - 2 * M, 22, "F");
    doc.setTextColor(120, 40, 20);
    doc.setFont("helvetica", "bold");
    doc.text("PROVISIONAL — allocation is not yet complete.", M + 8, y + 15);
    y += 34;
  }
  doc.setTextColor(30, 20, 20);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(
    `Teams: ${p.totalTeams}    Domains: ${p.totalDomains}    Confirmed assignments: ${p.confirmed} / ${p.requiredSlots}`,
    M,
    y,
  );
  y += 18;

  const ink: [number, number, number] = [30, 20, 20];
  const red: [number, number, number] = [205, 30, 35];
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M, bottom: 50 },
    head: [["#", "Domain", "Team 1", "Team 2"]],
    body: domainRows(s).map((d) => [
      d.no,
      d.domain + (d.description ? `\n${d.description}` : ""),
      d.teams[0] ? `${d.teams[0].name}\n${d.teams[0].reg}` : "—",
      d.teams[1] ? `${d.teams[1].name}\n${d.teams[1].reg}` : "—",
    ]),
    headStyles: { fillColor: red, textColor: [255, 248, 230], fontStyle: "bold" },
    styles: { fontSize: 9.5, cellPadding: 6, lineColor: ink, lineWidth: 0.5 },
    alternateRowStyles: { fillColor: [252, 245, 228] },
    columnStyles: { 0: { cellWidth: 26 } },
  });

  doc.addPage();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Team-wise allocation", M, M + 10);
  autoTable(doc, {
    startY: M + 24,
    margin: { left: M, right: M, bottom: 50 },
    head: [["Reg ID", "Team", "Leader", "Size", "Domain"]],
    body: teamRows(s).map((t) => [t.reg, t.name, t.leader, t.size, t.domain || "Unassigned"]),
    headStyles: { fillColor: ink, textColor: [255, 220, 90], fontStyle: "bold" },
    styles: { fontSize: 9.5, cellPadding: 5, lineColor: ink, lineWidth: 0.5 },
    alternateRowStyles: { fillColor: [252, 245, 228] },
  });

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8.5);
    doc.setTextColor(110, 90, 80);
    doc.setFont("helvetica", "normal");
    const h = doc.internal.pageSize.getHeight();
    doc.text(`${s.config.eventName} · ${s.config.parentEventName}`, M, h - 24);
    doc.text(`Page ${i} of ${pages}`, W - M, h - 24, { align: "right" });
  }
  doc.save(
    `${slug(s.config.eventName)}-allocation-${final ? "final" : "provisional"}-${stamp()}.pdf`,
  );
}

/* ---------- DOCX ---------- */

export async function exportDocx(s: AppState) {
  const d = await import("docx");
  const { final, title, sub } = heading(s);
  const p = progress(s);
  const border = { style: d.BorderStyle.SINGLE, size: 6, color: "1E1414" };
  const borders = { top: border, bottom: border, left: border, right: border };
  const cell = (text: string, head = false) =>
    new d.TableCell({
      borders,
      shading: head ? { fill: "CD1E23", type: d.ShadingType.CLEAR, color: "auto" } : undefined,
      margins: { top: 80, bottom: 80, left: 100, right: 100 },
      children: text.split("\n").map(
        (line) =>
          new d.Paragraph({
            children: [
              new d.TextRun({ text: line, bold: head, color: head ? "FFF8E6" : "1E1414" }),
            ],
          }),
      ),
    });
  const table = (rows: string[][]) =>
    new d.Table({
      width: { size: 100, type: d.WidthType.PERCENTAGE },
      rows: rows.map(
        (r, i) =>
          new d.TableRow({ tableHeader: i === 0, children: r.map((c) => cell(c, i === 0)) }),
      ),
    });

  const logo = await imageDataUrl(EVENT_ASSETS.logo);
  const children: (InstanceType<typeof d.Paragraph> | InstanceType<typeof d.Table>)[] = [];
  if (logo) {
    const bin = Uint8Array.from(atob(logo.data.split(",")[1]), (c) => c.charCodeAt(0));
    children.push(
      new d.Paragraph({
        children: [
          new d.ImageRun({
            type: "png",
            data: bin,
            transformation: { width: (logo.w / logo.h) * 50, height: 50 },
          }),
        ],
      }),
    );
  }
  children.push(
    new d.Paragraph({ heading: d.HeadingLevel.TITLE, children: [new d.TextRun(title)] }),
    new d.Paragraph({ children: [new d.TextRun({ text: sub, italics: true })] }),
    new d.Paragraph({ children: [new d.TextRun(`Generated ${new Date().toLocaleString()}`)] }),
  );
  if (!final)
    children.push(
      new d.Paragraph({
        children: [
          new d.TextRun({
            text: "PROVISIONAL — allocation is not yet complete.",
            bold: true,
            color: "B02818",
          }),
        ],
      }),
    );
  children.push(
    new d.Paragraph({
      spacing: { after: 200 },
      children: [
        new d.TextRun(
          `Teams: ${p.totalTeams}   Domains: ${p.totalDomains}   Confirmed assignments: ${p.confirmed} / ${p.requiredSlots}`,
        ),
      ],
    }),
    new d.Paragraph({
      heading: d.HeadingLevel.HEADING_1,
      children: [new d.TextRun("Domain-wise allocation")],
    }),
    table([
      ["#", "Domain", "Team 1", "Team 2"],
      ...domainRows(s).map((r) => [
        String(r.no),
        r.domain + (r.description ? `\n${r.description}` : ""),
        r.teams[0] ? `${r.teams[0].name}\n${r.teams[0].reg}` : "—",
        r.teams[1] ? `${r.teams[1].name}\n${r.teams[1].reg}` : "—",
      ]),
    ]),
    new d.Paragraph({
      pageBreakBefore: true,
      heading: d.HeadingLevel.HEADING_1,
      children: [new d.TextRun("Team-wise allocation")],
    }),
    table([
      ["Reg ID", "Team", "Leader", "Size", "Domain"],
      ...teamRows(s).map((t) => [
        t.reg,
        t.name,
        t.leader,
        String(t.size),
        t.domain || "Unassigned",
      ]),
    ]),
  );

  const doc = new d.Document({
    creator: s.config.organiserName,
    title,
    sections: [
      {
        headers: {
          default: new d.Header({
            children: [
              new d.Paragraph({
                alignment: d.AlignmentType.RIGHT,
                children: [
                  new d.TextRun({
                    text: `${s.config.eventName} · ${s.config.parentEventName}`,
                    size: 16,
                    color: "6E5A50",
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new d.Footer({
            children: [
              new d.Paragraph({
                alignment: d.AlignmentType.CENTER,
                children: [
                  new d.TextRun({
                    children: ["Page ", d.PageNumber.CURRENT, " of ", d.PageNumber.TOTAL_PAGES],
                    size: 16,
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
  const blob = await d.Packer.toBlob(doc);
  download(
    blob,
    `${slug(s.config.eventName)}-allocation-${final ? "final" : "provisional"}-${stamp()}.docx`,
  );
}
