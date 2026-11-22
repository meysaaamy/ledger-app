"use client";

import React, { useState } from "react";
import { B0, formatMoneyFa, numToFaWord, parseMoney } from "@/domain/math";

interface MoneyInputProps {
  value: string; // exact integer Toman string (e.g. "2500000" or "")
  onChange: (nextAmountString: string) => void;
  label?: string;
  required?: boolean;
  placeholder?: string;
  disabled?: boolean;
}

export function MoneyInput({
  value,
  onChange,
  label,
  required,
  placeholder = "مثلاً ۲٬۵۰۰٬۰۰۰",
  disabled = false,
}: MoneyInputProps) {
  const [warnClamp, setWarnClamp] = useState(false);
  const [warnDec, setWarnDec] = useState(false);

  const parsed = parseMoney(value);
  const displayVal = value === "" ? "" : parsed.formattedFa;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (!raw.trim()) {
      setWarnClamp(false);
      setWarnDec(false);
      onChange("");
      return;
    }
    const next = parseMoney(raw);
    setWarnClamp(next.clamped);
    setWarnDec(next.hadDecimals);
    if (next.isEmpty) {
      onChange("");
    } else {
      onChange(next.amount.toString());
    }
  };

  return (
    <div className="space-y-1.5">
      {label && (
        <label
          className="block text-sm font-semibold"
          style={{ color: "var(--st-text)" }}
        >
          {label} {required && <span style={{ color: "var(--st-danger)" }}>*</span>}
        </label>
      )}
      <div className="relative flex items-center">
        <input
          type="text"
          inputMode="numeric"
          dir="ltr"
          disabled={disabled}
          value={displayVal}
          onChange={handleChange}
          placeholder={placeholder}
          className="st-input num text-left pl-16 pr-3.5 font-semibold text-base"
        />
        <span
          className="absolute left-3 text-xs font-bold px-2 py-1 rounded-md select-none"
          style={{
            backgroundColor: "var(--st-bg)",
            color: "var(--st-text-dim)",
            border: "1px solid var(--st-border)",
          }}
        >
          تومان
        </span>
      </div>

      {!parsed.isEmpty && parsed.amount > B0 && (
        <p
          className="text-xs font-medium pr-1"
          style={{ color: "var(--st-accent)" }}
        >
          معادل حروف: {numToFaWord(parsed.amount, true)}
        </p>
      )}

      {warnClamp && (
        <p
          className="text-xs font-semibold pr-1"
          style={{ color: "var(--st-warn)" }}
        >
          هشدار: مبلغ به سقف مجاز (۹۹۹٬۹۹۹٬۹۹۹٬۹۹۹ تومان) محدود شد.
        </p>
      )}

      {warnDec && (
        <p
          className="text-xs font-medium pr-1"
          style={{ color: "var(--st-text-dim)" }}
        >
          توجه: مبالغ به تومان صحیح ثبت می‌شوند و بخش اعشاری نادیده گرفته شد.
        </p>
      )}
    </div>
  );
}

export function MoneyText({
  amount,
  signed = false,
  colored = false,
  withUnit = true,
  className = "",
}: {
  amount: bigint | string;
  signed?: boolean;
  colored?: boolean;
  withUnit?: boolean;
  className?: string;
}) {
  const b = typeof amount === "bigint" ? amount : BigInt(amount || "0");
  const color = !colored
    ? undefined
    : b < B0
    ? "var(--st-danger)"
    : b > B0
    ? "var(--st-success)"
    : "var(--st-text-dim)";

  return (
    <span className={`num inline-flex items-baseline gap-1 ${className}`} style={{ color }}>
      <span dir="ltr">{formatMoneyFa(b, signed)}</span>
      {withUnit && (
        <span className="text-[0.75em] font-normal opacity-80">تومان</span>
      )}
    </span>
  );
}
