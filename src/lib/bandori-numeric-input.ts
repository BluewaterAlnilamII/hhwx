import type { ChangeEvent, ClipboardEvent, InputEvent, KeyboardEvent } from "react";

function integerDigits(value: string): string | null {
  const digits = value.trim().replace(/,/g, "");
  return /^\d+$/.test(digits) ? digits : null;
}

// Keep the decimal point editable while the user types the fractional part.
export function decimalInputText(value: string): string | null {
  const text = value.trim();
  if (!text || !/^\d*(?:\.\d{0,2})?$/.test(text)) return null;
  return text.replace(/^0+(?=\d)/, "").replace(/^\./, "0.");
}

export function parseNonNegativeInteger(value: string): number | null {
  const digits = integerDigits(value);
  if (digits === null) return null;
  const number = Number(digits);
  return Number.isSafeInteger(number) ? number : null;
}

/** An empty optional minimum and an explicit zero both mean unrestricted. */
export function parseIntegerMinimum(value: string): number | null {
  return value.trim() ? parseNonNegativeInteger(value) : 0;
}

function formatInteger(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function numericInputProps(value: string, onChange: (value: string) => void, inputMode: "numeric" | "decimal") {
  const grouped = inputMode === "numeric";
  const normalize = grouped ? integerDigits : decimalInputText;
  const digits = grouped ? integerDigits(value) : null;
  function acceptsInsertion(input: HTMLInputElement, text: string) {
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    return normalize(input.value.slice(0, start) + text + input.value.slice(end)) !== null;
  }
  return {
    type: "text",
    inputMode,
    value: digits === null ? value : formatInteger(digits),
    onBeforeInput(event: InputEvent<HTMLInputElement>) {
      if (event.data && !acceptsInsertion(event.currentTarget, event.data)) event.preventDefault();
    },
    onPaste(event: ClipboardEvent<HTMLInputElement>) {
      const text = event.clipboardData.getData("text");
      if (text && !acceptsInsertion(event.currentTarget, text)) event.preventDefault();
    },
    onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
      if (!grouped || event.altKey || event.ctrlKey || event.metaKey) return;
      const input = event.currentTarget;
      const start = input.selectionStart;
      if (start === null || start !== input.selectionEnd) return;
      if (event.key === "Backspace" && input.value[start - 1] === ",") input.setSelectionRange(start - 1, start - 1);
      if (event.key === "Delete" && input.value[start] === ",") input.setSelectionRange(start + 1, start + 1);
    },
    onChange(event: ChangeEvent<HTMLInputElement>) {
      const input = event.currentTarget;
      const text = input.value;
      const raw = text === "" ? "" : normalize(text);
      if (raw === null) {
        // Let a saved draft from an older format be shortened one character at a time.
        if (text.length < value.length && normalize(value) === null
          && (event.nativeEvent as globalThis.InputEvent).inputType?.startsWith("delete")) onChange(text);
        return;
      }
      if (!grouped) {
        onChange(raw);
        return;
      }
      const formatted = formatInteger(raw);
      let remaining = text.slice(0, input.selectionStart ?? text.length).replace(/\D/g, "").length;
      let cursor = 0;
      while (remaining > 0 && cursor < formatted.length) {
        if (formatted[cursor] !== ",") remaining--;
        cursor++;
      }
      input.value = formatted;
      input.setSelectionRange(cursor, cursor);
      onChange(raw);
    },
  };
}
