"use client";

import { Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type AdminColumnDef<Row extends Record<string, unknown>> = {
  key: keyof Row & string;
  label: string;
  type?: "text" | "number";
  nullable?: boolean;
};

type Props<Row extends Record<string, unknown>> = {
  columns: AdminColumnDef<Row>[];
  rows: Row[];
  onChange: (rows: Row[]) => void;
  onAddRow: () => Row;
  addLabel: string;
};

export function AdminArrayTable<Row extends Record<string, unknown>>({
  columns,
  rows,
  onChange,
  onAddRow,
  addLabel,
}: Props<Row>) {
  const updateCell = (rowIndex: number, key: keyof Row & string, raw: string) => {
    const col = columns.find((c) => c.key === key);
    const next = rows.map((row, i) => {
      if (i !== rowIndex) return row;
      if (col?.type === "number") {
        if (raw.trim() === "" && col.nullable) {
          return { ...row, [key]: null };
        }
        const n = Number(raw);
        return { ...row, [key]: Number.isFinite(n) ? n : row[key] };
      }
      return { ...row, [key]: raw };
    });
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow className="border-border hover:bg-transparent">
              {columns.map((c) => (
                <TableHead key={c.key} className="whitespace-nowrap text-xs">
                  {c.label}
                </TableHead>
              ))}
              <TableHead className="sticky right-0 w-10 bg-background" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, ri) => (
              <TableRow key={ri} className="border-border">
                {columns.map((c) => {
                  const val = row[c.key];
                  const display =
                    val == null
                      ? ""
                      : typeof val === "number"
                        ? String(val)
                        : String(val);
                  return (
                    <TableCell key={c.key} className="p-1">
                      <Input
                        className="h-8 min-w-[4.5rem] border-border bg-card text-xs"
                        type={c.type === "number" ? "number" : "text"}
                        value={display}
                        onChange={(e) => updateCell(ri, c.key, e.target.value)}
                      />
                    </TableCell>
                  );
                })}
                <TableCell className="sticky right-0 bg-background p-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-10 text-muted-foreground hover:text-destructive sm:size-8"
                    onClick={() => onChange(rows.filter((_, i) => i !== ri))}
                    aria-label="Remove row"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="border-border"
        onClick={() => onChange([...rows, onAddRow()])}
      >
        {addLabel}
      </Button>
    </div>
  );
}
