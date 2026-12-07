import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { javascript, javascriptLanguage } from "@codemirror/lang-javascript";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { Annotation, Compartment, EditorState, Prec } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, placeholder as cmPlaceholder } from "@codemirror/view";
import { highlightCode, tagHighlighter, tags } from "@lezer/highlight";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { cn } from "@/lib/cn";

/** Marks document changes pushed in from the `value` prop, so they don't echo back via onChange. */
const externalChange = Annotation.define<boolean>();

const TOKEN_RULES = [
  {
    key: "comment",
    tag: tags.comment,
    color: "var(--syntax-comment)",
    fontStyle: "italic" as const,
  },
  { key: "string", tag: [tags.string, tags.special(tags.string)], color: "var(--syntax-string)" },
  { key: "number", tag: tags.number, color: "var(--syntax-number)" },
  { key: "keyword", tag: [tags.keyword, tags.operatorKeyword], color: "var(--syntax-keyword)" },
  {
    key: "fn",
    tag: [tags.function(tags.variableName), tags.function(tags.propertyName)],
    color: "var(--syntax-fn)",
  },
  { key: "prop", tag: tags.propertyName, color: "var(--syntax-prop)" },
  {
    key: "var",
    tag: [tags.variableName, tags.definition(tags.variableName)],
    color: "var(--syntax-var)",
  },
  { key: "bool", tag: [tags.bool, tags.null], color: "var(--syntax-bool)" },
  { key: "punct", tag: [tags.punctuation, tags.bracket, tags.paren], color: "var(--syntax-punct)" },
  { key: "op", tag: tags.operator, color: "var(--syntax-op)" },
] as const;

const hardwareHighlight = HighlightStyle.define(
  TOKEN_RULES.map((rule) =>
    "fontStyle" in rule
      ? { tag: rule.tag, color: rule.color, fontStyle: rule.fontStyle }
      : { tag: rule.tag, color: rule.color },
  ),
);

const staticHighlighter = tagHighlighter(
  TOKEN_RULES.map((rule) => ({ tag: rule.tag, class: rule.key })),
);

const TOKEN_STYLE_MAP: Record<string, CSSProperties> = Object.fromEntries(
  TOKEN_RULES.map((rule) => [
    rule.key,
    "fontStyle" in rule ? { color: rule.color, fontStyle: rule.fontStyle } : { color: rule.color },
  ]),
);

interface HighlightSegment {
  text: string;
  style?: CSSProperties;
}

function tokenizeLines(code: string): HighlightSegment[][] {
  const tree = javascriptLanguage.parser.parse(code);
  const lines: HighlightSegment[][] = [[]];
  let current = lines[0]!;

  highlightCode(
    code,
    tree,
    staticHighlighter,
    (text, classes) => {
      const style = classes
        ? (TOKEN_STYLE_MAP[classes] ?? TOKEN_STYLE_MAP[classes.split(" ")[0] ?? ""])
        : undefined;
      current.push(style ? { text, style } : { text });
    },
    () => {
      current = [];
      lines.push(current);
    },
  );

  return lines;
}

/** Computes the minimal slice diff so external value updates keep cursor & undo history intact. */
function externalDiff(current: string, next: string) {
  let start = 0;
  const maxStart = Math.min(current.length, next.length);
  while (start < maxStart && current[start] === next[start]) start++;
  let endCur = current.length;
  let endNext = next.length;
  while (endCur > start && endNext > start && current[endCur - 1] === next[endNext - 1]) {
    endCur--;
    endNext--;
  }
  return { from: start, to: endCur, insert: next.slice(start, endNext) };
}

function createHardwareTheme(compact: boolean) {
  return EditorView.theme(
    {
      "&": {
        backgroundColor: "transparent",
        color: "var(--color-bone)",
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
        padding: compact ? "6px 10px" : "12px 14px",
        caretColor: "var(--cm-caret)",
        minHeight: compact ? "82px" : "160px",
      },
      ".cm-line": {
        padding: "0",
      },
      ".cm-cursor, .cm-dropCursor": {
        borderLeftColor: "var(--cm-caret)",
        borderLeftWidth: "2px",
      },
      "&.cm-focused": {
        outline: "none",
      },
      ".cm-selectionBackground, ::selection": {
        backgroundColor: "var(--cm-selection) !important",
      },
      ".cm-gutters": {
        backgroundColor: "var(--cm-gutter-bg)",
        color: "var(--cm-gutter-fg)",
        borderRight: "1px solid var(--cm-gutter-border)",
        fontSize: "11px",
      },
      ".cm-activeLineGutter": {
        backgroundColor: "var(--cm-active-gutter-bg)",
        color: "var(--cm-active-gutter-fg)",
      },
      ".cm-placeholder": {
        color: "var(--cm-placeholder)",
        fontStyle: "italic",
      },
    },
    { dark: true },
  );
}

interface StaticCodePreviewProps {
  value: string;
  placeholder: string;
  compact: boolean;
  className?: string;
  onActivateClick: (e: MouseEvent<HTMLDivElement>) => void;
  onActivateFocus: () => void;
}

const StaticCodePreview = memo(function StaticCodePreview({
  value,
  placeholder,
  compact,
  className,
  onActivateClick,
  onActivateFocus,
}: StaticCodePreviewProps) {
  const lines = useMemo(() => (value.length > 0 ? tokenizeLines(value) : null), [value]);

  return (
    <div
      role="textbox"
      aria-multiline="true"
      tabIndex={0}
      onMouseDown={onActivateClick}
      onFocus={onActivateFocus}
      className={cn(
        "h-full w-full cursor-text overflow-auto font-mono break-words whitespace-pre-wrap text-bone focus:outline-none",
        compact
          ? "min-h-[82px] px-[10px] py-[6px] text-[12px] leading-[1.45]"
          : "min-h-[160px] px-[14px] py-[12px] text-[13px] leading-[1.55]",
        className,
      )}
    >
      {lines ? (
        lines.map((segments, lineIdx) => (
          <div key={lineIdx}>
            {segments.length === 0 ? (
              <br />
            ) : (
              segments.map((seg, segIdx) =>
                seg.style ? (
                  <span key={segIdx} style={seg.style}>
                    {seg.text}
                  </span>
                ) : (
                  seg.text
                ),
              )
            )}
          </div>
        ))
      ) : (
        <div className="text-[var(--cm-placeholder)] italic">{placeholder}</div>
      )}
    </div>
  );
});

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
  /**
   * Mount a lightweight Lezer-highlighted preview at rest and swap in CodeMirror 6 only while
   * focused, keeping per-cell undo history in memory with at most one live EditorView in the grid.
   */
  lazy?: boolean;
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
  lazy = false,
}: CodeCellEditorProps) {
  const [active, setActive] = useState(!lazy || autoFocus);
  const mounted = !lazy || active;

  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const savedStateRef = useRef<EditorState | null>(null);
  const placeholderCompartmentRef = useRef<Compartment | null>(null);
  if (!placeholderCompartmentRef.current) {
    placeholderCompartmentRef.current = new Compartment();
  }
  const pendingClickRef = useRef<{ x: number; y: number } | null>(null);
  const focusOnMountRef = useRef(autoFocus);
  const valueRef = useRef(value);
  valueRef.current = value;
  const placeholderRef = useRef(placeholder);
  placeholderRef.current = placeholder;

  const onChangeRef = useRef(onChange);
  const onEvaluateRef = useRef(onEvaluate);
  const onTogglePlayRef = useRef(onTogglePlay);
  const onFocusChangeRef = useRef(onFocusChange);

  onChangeRef.current = onChange;
  onEvaluateRef.current = onEvaluate;
  onTogglePlayRef.current = onTogglePlay;
  onFocusChangeRef.current = onFocusChange;

  const handleActivateClick = useCallback((e: MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    pendingClickRef.current = { x: e.clientX, y: e.clientY };
    focusOnMountRef.current = true;
    setActive(true);
  }, []);

  const handleActivateFocus = useCallback(() => {
    pendingClickRef.current = null;
    focusOnMountRef.current = true;
    setActive(true);
  }, []);

  useLayoutEffect(() => {
    if (!mounted) return;
    const host = hostRef.current;
    if (!host) return;

    const placeholderCompartment = placeholderCompartmentRef.current!;

    const extensions = [
      history(),
      javascript(),
      syntaxHighlighting(hardwareHighlight),
      createHardwareTheme(compact),
      EditorView.lineWrapping,
      placeholderCompartment.of(cmPlaceholder(placeholderRef.current)),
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
          const focused = update.view.hasFocus;
          onFocusChangeRef.current?.(focused);
          if (lazy && !focused) {
            savedStateRef.current = update.state;
            setActive(false);
          }
        }
      }),
    ];

    if (showLineNumbers) {
      extensions.push(lineNumbers());
    }

    let state: EditorState;
    const latestValue = valueRef.current;
    if (lazy && savedStateRef.current) {
      const saved = savedStateRef.current;
      const savedText = saved.doc.toString();
      state =
        savedText === latestValue
          ? saved
          : saved.update({
              changes: externalDiff(savedText, latestValue),
              annotations: externalChange.of(true),
            }).state;
    } else {
      state = EditorState.create({
        doc: latestValue,
        extensions,
      });
    }

    const view = new EditorView({
      state,
      parent: host,
    });
    viewRef.current = view;

    if (focusOnMountRef.current) {
      focusOnMountRef.current = false;
      view.focus();
      const clickCoords = pendingClickRef.current;
      pendingClickRef.current = null;
      if (clickCoords) {
        const pos = view.posAtCoords(clickCoords) ?? view.state.doc.length;
        view.dispatch({ selection: { anchor: pos } });
      }
    }

    return () => {
      if (lazy) {
        savedStateRef.current = view.state;
      }
      view.destroy();
      viewRef.current = null;
    };
  }, [mounted, lazy, compact, showLineNumbers]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: placeholderCompartmentRef.current!.reconfigure(cmPlaceholder(placeholder)),
    });
  }, [placeholder]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (value !== current) {
      view.dispatch({
        changes: externalDiff(current, value),
        annotations: externalChange.of(true),
      });
    }
  }, [value]);

  if (!mounted) {
    return (
      <StaticCodePreview
        value={value}
        placeholder={placeholder}
        compact={compact}
        className={className}
        onActivateClick={handleActivateClick}
        onActivateFocus={handleActivateFocus}
      />
    );
  }

  return <div ref={hostRef} className={cn("h-full w-full", className)} />;
}
