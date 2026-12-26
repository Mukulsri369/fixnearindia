import { Languages, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "./LanguageProvider";

export function LanguageToggle() {
  const { language, toggleLanguage, isTranslating } = useLanguage();

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={toggleLanguage}
      data-no-translate
      aria-label={language === "hi" ? "Switch to English" : "Switch to Hindi"}
      title={language === "hi" ? "Switch to English" : "हिंदी में देखें"}
      className="group gap-1.5 font-medium transition-all duration-200"
    >
      {isTranslating ? (
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
      ) : (
        <Languages className="h-4 w-4 transition-transform duration-200 group-hover:scale-110" />
      )}
      <span className="text-xs tracking-wide transition-opacity duration-200">
        {language === "hi" ? "EN" : "हिं"}
      </span>
    </Button>
  );
}
