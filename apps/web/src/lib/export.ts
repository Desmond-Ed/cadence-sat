import type { Assignment, Resource, ScenarioTemplate, Task } from "../types/cadence";

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function nextMondayUtc(): Date {
  const now = new Date();
  const day = now.getUTCDay();
  const daysUntilMonday = (8 - day) % 7 || 7;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysUntilMonday));
}

function formatIcsDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

export function buildScheduleCsv(template: ScenarioTemplate, assignments: Assignment[]): string {
  const resourceMap = new Map<string, Resource>(template.resources.map((r) => [r.id, r]));
  const taskMap = new Map<string, Task>(template.tasks.map((t) => [t.id, t]));

  const header = [
    "slot_index",
    "slot_label",
    "task_id",
    "task_name",
    "resource_id",
    "resource_name",
    "required_skills",
  ];

  const rows = [...assignments]
    .sort((a, b) => a.slot - b.slot || a.task_id.localeCompare(b.task_id))
    .map((item) => {
      const resource = resourceMap.get(item.resource_id);
      const task = taskMap.get(item.task_id);
      const slotLabel = template.slot_labels[item.slot] ?? `Slot ${item.slot}`;
      return [
        String(item.slot),
        slotLabel,
        item.task_id,
        task?.name ?? item.task_id,
        item.resource_id,
        resource?.name ?? item.resource_id,
        (task?.required_skills ?? []).join("|"),
      ]
        .map(escapeCsvCell)
        .join(",");
    });

  return [header.join(","), ...rows].join("\r\n");
}

export function buildScheduleIcs(template: ScenarioTemplate, assignments: Assignment[]): string {
  const resourceMap = new Map<string, Resource>(template.resources.map((r) => [r.id, r]));
  const taskMap = new Map<string, Task>(template.tasks.map((t) => [t.id, t]));
  const anchorMonday = nextMondayUtc();
  const stamp = formatIcsDateTime(new Date());

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CadenceSAT//Neuro-Symbolic Constraint Scheduler//EN",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${escapeIcsText(template.title)}`,
  ];

  const sorted = [...assignments].sort(
    (a, b) => a.slot - b.slot || a.task_id.localeCompare(b.task_id),
  );

  for (const item of sorted) {
    const resource = resourceMap.get(item.resource_id);
    const task = taskMap.get(item.task_id);
    const slotLabel = template.slot_labels[item.slot] ?? `Slot ${item.slot}`;

    let dayOffset = item.slot;
    let startHour = 8;
    let durationHours = 8;

    if (template.domain === "clinic") {
      dayOffset = Math.floor(item.slot / 3);
      const shiftPart = item.slot % 3;
      startHour = shiftPart === 0 ? 7 : shiftPart === 1 ? 15 : 23;
      durationHours = 8;
    }

    const start = new Date(anchorMonday.getTime());
    start.setUTCDate(start.getUTCDate() + dayOffset);
    start.setUTCHours(startHour, 0, 0, 0);

    const end = new Date(start.getTime() + durationHours * 3600 * 1000);

    const summary = `${task?.name ?? item.task_id} - ${resource?.name ?? item.resource_id}`;
    const description = [
      `Scenario: ${template.title}`,
      `Slot: ${slotLabel} (index ${item.slot})`,
      `Resource: ${resource?.name ?? item.resource_id} (${item.resource_id})`,
      `Task: ${task?.name ?? item.task_id} (${item.task_id})`,
      `Required Skills: ${(task?.required_skills ?? []).join(", ") || "None"}`,
    ].join("\n");

    lines.push(
      "BEGIN:VEVENT",
      `UID:${item.task_id}-${item.resource_id}-${item.slot}@cadencesat.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${formatIcsDateTime(start)}`,
      `DTEND:${formatIcsDateTime(end)}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function downloadScheduleCsv(template: ScenarioTemplate, assignments: Assignment[]): void {
  const csv = buildScheduleCsv(template, assignments);
  triggerDownload(`${template.id}-schedule.csv`, csv, "text/csv;charset=utf-8");
}

export function downloadScheduleIcs(template: ScenarioTemplate, assignments: Assignment[]): void {
  const ics = buildScheduleIcs(template, assignments);
  triggerDownload(`${template.id}-schedule.ics`, ics, "text/calendar;charset=utf-8");
}
