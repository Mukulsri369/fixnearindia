import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { lookupHindi } from "@/lib/i18n-hi";
import { translateTexts } from "@/lib/translate.functions";

type Language = "en" | "hi";

type LanguageContextValue = {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  isTranslating: boolean;
  t: (text: string) => string;
};

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

const STORAGE_KEY = "fixnear-language";
const CACHE_KEY = "fixnear-hi-cache";
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "TEXTAREA"]);
const ATTRS = ["placeholder", "aria-label", "title", "alt"] as const;

type Unit =
  | { kind: "text"; node: Text; raw: string; original: string }
  | { kind: "attr"; node: Element; attr: string; raw: string; original: string };

function isTranslatable(value: string) {
  const text = value.trim();
  if (text.length < 2 || text.length > 600) return false;
  if (!/[A-Za-z]{2}/.test(text)) return false;
  // Skip emails, URLs, and pure uppercase acronyms like "AMC", "GSTIN", "IFSC"
  if (/^https?:\/\//i.test(text) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return false;
  return true;
}

function replaceTrimmed(raw: string, translated: string) {
  const trimmed = raw.trim();
  const start = raw.indexOf(trimmed);
  if (start === -1) return translated;
  return `${raw.slice(0, start)}${translated}${raw.slice(start + trimmed.length)}`;
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>("en");
  const [isTranslating, setIsTranslating] = useState(false);

  const cacheRef = useRef<Map<string, string>>(new Map());
  const originalTextRef = useRef<WeakMap<Text, string>>(new WeakMap());
  const originalAttrRef = useRef<WeakMap<Element, Map<string, string>>>(new WeakMap());
  const appliedNodesRef = useRef<Set<Text>>(new Set());
  const appliedAttrsRef = useRef<Set<Element>>(new Set());
  const translatedValues = useRef<Set<string>>(new Set());
  const languageRef = useRef<Language>("en");
  const runningRef = useRef(false);
  const pendingRef = useRef(false);
  const applyingRef = useRef(false);
  const failedRef = useRef<Set<string>>(new Set());
  const aiDisabledRef = useRef(false);

  const resolveLocal = useCallback((source: string): string | null => {
    const key = source.trim();
    if (!key) return null;
    const dict = lookupHindi(key);
    if (dict) return dict;
    const cached = cacheRef.current.get(key);
    if (cached) return cached;
    return null;
  }, []);

  const t = useCallback(
    (text: string) => {
      if (language !== "hi") return text;
      return resolveLocal(text) ?? text;
    },
    [language, resolveLocal],
  );

  // Restore exact original English strings without reloading the page.
  const restoreEnglish = useCallback(() => {
    if (typeof document === "undefined") return;
    applyingRef.current = true;
    try {
      for (const node of appliedNodesRef.current) {
        const orig = originalTextRef.current.get(node);
        if (orig !== undefined && node.isConnected && node.nodeValue !== orig) {
          node.nodeValue = orig;
        }
      }
      appliedNodesRef.current.clear();

      for (const el of appliedAttrsRef.current) {
        const attrMap = originalAttrRef.current.get(el);
        if (!attrMap || !el.isConnected) continue;
        for (const [attr, orig] of attrMap.entries()) {
          if (el.getAttribute(attr) !== orig) el.setAttribute(attr, orig);
        }
      }
      appliedAttrsRef.current.clear();
    } finally {
      applyingRef.current = false;
    }
  }, []);

  const persistCache = useCallback(() => {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(cacheRef.current)));
    } catch {
      /* ignore quota / privacy mode errors */
    }
  }, []);

  const collectUnits = useCallback(() => {
    const units: Unit[] = [];
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
      {
        acceptNode(node) {
          const element = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element);
          if (!element) return NodeFilter.FILTER_REJECT;
          if (SKIP_TAGS.has(element.tagName)) return NodeFilter.FILTER_REJECT;
          if (element.closest("[data-no-translate]")) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      },
    );

    let current: Node | null = walker.nextNode();
    while (current) {
      if (current.nodeType === Node.TEXT_NODE) {
        const textNode = current as Text;
        const raw = textNode.nodeValue ?? "";
        const key = raw.trim();
        if (isTranslatable(raw) && !translatedValues.current.has(key)) {
          // Record the original English value if React replaced text cleanly.
          const original = originalTextRef.current.get(textNode);
          if (original === undefined || (!translatedValues.current.has(key) && original !== raw)) {
            originalTextRef.current.set(textNode, raw);
          }
          units.push({
            kind: "text",
            node: textNode,
            raw,
            original: originalTextRef.current.get(textNode) ?? raw,
          });
        }
      } else {
        const element = current as Element;
        for (const attr of ATTRS) {
          const raw = element.getAttribute(attr);
          if (!raw || !isTranslatable(raw)) continue;
          if (translatedValues.current.has(raw.trim())) continue;
          let attrMap = originalAttrRef.current.get(element);
          if (!attrMap) {
            attrMap = new Map();
            originalAttrRef.current.set(element, attrMap);
          }
          if (!attrMap.has(attr) || attrMap.get(attr) !== raw) {
            attrMap.set(attr, raw);
          }
          units.push({
            kind: "attr",
            node: element,
            attr,
            raw,
            original: attrMap.get(attr) ?? raw,
          });
        }
      }
      current = walker.nextNode();
    }
    return units;
  }, []);

  const applyUnit = useCallback((unit: Unit, translated: string) => {
    const next = replaceTrimmed(unit.raw, translated);
    translatedValues.current.add(translated.trim());
    applyingRef.current = true;
    try {
      if (unit.kind === "text") {
        if (unit.node.nodeValue !== next) unit.node.nodeValue = next;
        appliedNodesRef.current.add(unit.node);
      } else {
        if (unit.node.getAttribute(unit.attr) !== next) unit.node.setAttribute(unit.attr, next);
        appliedAttrsRef.current.add(unit.node);
      }
    } finally {
      applyingRef.current = false;
    }
  }, []);

  const translateDocument = useCallback(async () => {
    if (languageRef.current !== "hi" || typeof document === "undefined") return;
    if (runningRef.current) {
      pendingRef.current = true;
      return;
    }
    runningRef.current = true;

    try {
      const units = collectUnits();
      if (units.length === 0) return;

      // 1. Apply static dictionary + cached translations immediately (zero network latency).
      const missing: string[] = [];
      for (const unit of units) {
        const key = unit.original.trim();
        const local = resolveLocal(key);
        if (local) {
          applyUnit(unit, local);
        } else if (!aiDisabledRef.current && !failedRef.current.has(key) && !missing.includes(key)) {
          missing.push(key);
        }
      }

      if (missing.length === 0 || aiDisabledRef.current || languageRef.current !== "hi") return;

      // 2. Optionally translate remaining dynamic/user-generated strings via server fn.
      setIsTranslating(true);
      let updatedCache = false;
      for (let i = 0; i < missing.length; i += 50) {
        if (languageRef.current !== "hi" || aiDisabledRef.current) break;
        const batch = missing.slice(i, i + 50);
        try {
          const result = (await translateTexts({ data: { texts: batch, target: "hi" } })) as {
            translations: string[];
            skipped?: boolean;
          };
          if (result.skipped) {
            aiDisabledRef.current = true;
            break;
          }
          batch.forEach((source, index) => {
            const value = result.translations[index];
            if (value && value !== source) {
              cacheRef.current.set(source, value);
              translatedValues.current.add(value.trim());
              updatedCache = true;
            } else {
              failedRef.current.add(source);
            }
          });
        } catch {
          // Keep instant dictionary translations working without breaking the UI or spamming logs.
          aiDisabledRef.current = true;
          batch.forEach((source) => failedRef.current.add(source));
          break;
        }
      }
      if (updatedCache) persistCache();

      if (languageRef.current !== "hi") return;
      for (const unit of collectUnits()) {
        const local = resolveLocal(unit.original.trim());
        if (local) applyUnit(unit, local);
      }
    } finally {
      setIsTranslating(false);
      runningRef.current = false;
      if (pendingRef.current && languageRef.current === "hi") {
        pendingRef.current = false;
        void translateDocument();
      }
    }
  }, [applyUnit, collectUnits, persistCache, resolveLocal]);

  // Load stored cache and preference after mount (SSR-safe, no hydration mismatch).
  useEffect(() => {
    try {
      const stored = localStorage.getItem(CACHE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Record<string, string>;
        cacheRef.current = new Map(Object.entries(parsed));
        for (const value of cacheRef.current.values()) {
          translatedValues.current.add(value.trim());
        }
      }
    } catch {
      /* ignore */
    }
    try {
      if (localStorage.getItem(STORAGE_KEY) === "hi") {
        languageRef.current = "hi";
        setLanguageState("hi");
      }
    } catch {
      /* ignore */
    }
  }, []);

  const setLanguage = useCallback(
    (lang: Language) => {
      languageRef.current = lang;
      setLanguageState(lang);
      try {
        localStorage.setItem(STORAGE_KEY, lang);
      } catch {
        /* ignore */
      }
      if (lang === "en") {
        pendingRef.current = false;
        restoreEnglish();
      } else {
        void translateDocument();
      }
    },
    [restoreEnglish, translateDocument],
  );

  // Keep DOM translated across route changes and React re-renders (ignores self-mutations).
  useEffect(() => {
    if (language !== "hi") return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (applyingRef.current) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void translateDocument(), 80);
    };

    schedule();
    const observer = new MutationObserver((mutations) => {
      if (applyingRef.current) return;
      if (mutations.length > 0) schedule();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...ATTRS],
    });

    return () => {
      observer.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [language, translateDocument]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        toggleLanguage: () => setLanguage(language === "hi" ? "en" : "hi"),
        isTranslating,
        t,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used within LanguageProvider");
  return context;
}
