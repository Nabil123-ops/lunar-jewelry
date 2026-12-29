import { MapPin, Instagram, ArrowUpRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
export const locationUrl = "https://share.google/kDqSbdLJ2tGRPuPHu";
export const instagramUrl = "https://www.instagram.com/lunariajewels.lb/";
export function BoutiqueLinks() {
  const { t } = useI18n();
  return (
    <nav className="boutique-links" aria-label={t("contact")}>
      <a href={locationUrl} target="_blank" rel="noopener noreferrer">
        <MapPin size={17} />
        <span>{t("directions")}</span>
        <ArrowUpRight size={15} />
      </a>
      <a href={instagramUrl} target="_blank" rel="noopener noreferrer">
        <Instagram size={17} />
        <bdi dir="ltr">@lunariajewels.lb</bdi>
        <ArrowUpRight size={15} />
      </a>
    </nav>
  );
}
