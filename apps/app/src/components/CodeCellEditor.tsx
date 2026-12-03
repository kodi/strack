import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { Annotation, EditorState, Prec } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, placeholder as cmPlaceholder } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";

/** Marks document changes pushed in from the `value` prop, so they don't echo back via onChange. */
const externalChange = Annotation.define<boolean>();

const hardwareHighlight = HighlightStyle.define([
  { tag: tags.comment, color: "#5e6778", fontStyle: "italic" },
  { tag: [tags.string, tags.special(tags.string)], color: "#38e29d" },
  { tag: tags.number, color: "#f6b73c" },
  { tag: [tags.keyword, tags.operatorKeyword], color: "#b48eff" },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: "#38c6f4" },
  { tag: tags.propertyName, color: "#7dd3fc" },
  { tag: [tags.variableName, tags.definition(tags.variableName)], color: "#e8eaef" },
  { tag: [tags.bool, tags.null], color: "#f25f5c" },
  { tag: [tags.punctuation, tags.bracket, tags.paren], color: "#7b8496" },
  { tag: tags.operator, color: "#c084fc" },
]);

function createHardwareTheme(compact: boolean) {
  return EditorView.theme(
    {
      "&": {
        backgroundColor: "transparent",
        color: "#e8eaef",
        fontSize: compact ? "12px" : "13px",
        fontFamily: "var(--font-mono)",
        height: "100%",
      },
      ".cm-scroller": {
        fontFamily: "var(--font-mono)",
        lineHeight: compact ? "1.45" : "1.55",
        overflow: "auto",
      },
      ".cm-content": {
        padding: compact ? "8px 10px" : "12px 14px",
        caretColor: "#f6b73c",
        minHeight: compact ? "88px" : "160px",
      },
      ".cm-line": {
        padding: "0",
      },
      ".cm-cursor, .cm-dropCursor": {
        borderLeftColor: "#f6b73c",
        borderLeftWidth: "2px",
      },
      "&.cm-focused": {
        outline: "none",
      },
      ".cm-selectionBackground, ::selection": {
        backgroundColor: "rgba(56, 198, 244, 0.22) !important",
      },
      ".cm-gutters": {
        backgroundColor: "#101217",
        color: "#4f5666",
        borderRight: "1px solid #252932",
        fontSize: "11px",
      },
      ".cm-activeLineGutter": {
        backgroundColor: "#1a1d24",
        color: "#8a92a2",
      },
      ".cm-placeholder": {
        color: "#495060",
        fontStyle: "italic",
      },
    },
    { dark: true },
  );
}

interface CodeCellEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  onEvaluate?: () => void;
  onTogglePlay?: () => void;
  onFocusChange?: (focused: boolean) => void;
  placeholder?: string;
  showLineNumbers?: boolean;
  compact?: boolean;
  className?: string;
  autoFocus?: boolean;
}

export function CodeCellEditor({
  value,
  onChange,
  onEvaluate,
  onTogglePlay,
  onFocusChange,
  placeholder = '// s("bd sd")',
  showLineNumbers = false,
  compact = true,
  className,
  autoFocus = false,
}: CodeCellEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);

  const onChangeRef = useRef(onChange);
  const onEvaluateRef = useRef(onEvaluate);
  const onTogglePlayRef = useRef(onTogglePlay);
  const onFocusChangeRef = useRef(onFocusChange);

  onChangeRef.current = onChange;
  onEvaluateRef.current = onEvaluate;
  onTogglePlayRef.current = onTogglePlay;
  onFocusChangeRef.current = onFocusChange;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const extensions = [
      history(),
      javascript(),
      syntaxHighlighting(hardwareHighlight),
      createHardwareTheme(compact),
      EditorView.lineWrapping,
      cmPlaceholder(placeholder),
      Prec.highest(
        keymap.of([
          {
            key: "Mod-Enter",
            run: () => {
              onEvaluateRef.current?.();
              return true;
            },
          },
          {
            key: "Mod-.",
            run: () => {
              onTogglePlayRef.current?.();
              return true;
            },
          },
        ]),
      ),
      keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && !update.transactions.some((tr) => tr.annotation(externalChange))) {
          onChangeRef.current(update.state.doc.toString());
        }
        if (update.focusChanged) {
          onFocusChangeRef.current?.(update.view.hasFocus);
        }
      }),
    ];

    if (showLineNumbers) {
      extensions.push(lineNumbers());
    }

    const state = EditorState.create({
      doc: value,
      extensions,
    });

    const view = new EditorView({
      state,
      parent: host,
    });
    viewRef.current = view;

    if (autoFocus) {
      view.focus();
    }

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Only recreate editor if structural editor props change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compact, showLineNumbers, placeholder]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (value !== current) {
      // Replace only the changed span (e.g. one number rewritten by a fader move)
      // so the cursor, selection and undo history around it survive.
      let start = 0;
      const maxStart = Math.min(current.length, value.length);
      while (start < maxStart && current[start] === value[start]) start++;
      let endCur = current.length;
      let endVal = value.length;
      while (endCur > start && endVal > start && current[endCur - 1] === value[endVal - 1]) {
        endCur--;
        endVal--;
      }
      view.dispatch({
        changes: { from: start, to: endCur, insert: value.slice(start, endVal) },
        annotations: externalChange.of(true),
      });
    }
  }, [value]);

  return <div ref={hostRef} className={cn("h-full w-full", className)} />;
}
