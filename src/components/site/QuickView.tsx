import * as Dialog from "@radix-ui/react-dialog";
import { WhatsAppIcon } from "./Brand";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Eye, ShoppingBag, X } from "lucide-react";
import { useCart } from "@/lib/cart";
import { type Product } from "@/lib/catalog";
import { useI18n } from "@/lib/i18n";
import { PieceImage } from "./PieceImage";

export function QuickView({ piece }: { piece: Product }) {
  const { t } = useI18n();
  const { add } = useCart();
  return (
    <Dialog.Root>
      <Dialog.Trigger className="quick-trigger" aria-label={`${t("quickView")} · ${piece.name}`}>
        <Eye size={18} />
        <span>{t("quickView")}</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="quick-shade" />
        <Dialog.Content className="quick-panel">
          <Dialog.Close className="quick-close" aria-label={t("close")}>
            <X size={21} />
          </Dialog.Close>
          <PieceImage piece={piece} eager className="quick-photo" />
          <div className="quick-copy">
            <p className="eyebrow text-beige-dark">{piece.material}</p>
            <Dialog.Title className="text-4xl lg:text-5xl my-4">{piece.name}</Dialog.Title>
            <p className="text-lg">
              <bdi dir="ltr">$0</bdi> · {t("inquire")}
            </p>
            <Dialog.Description className="text-sm text-muted-foreground leading-6 my-5">
              {piece.description}
            </Dialog.Description>
            <Dialog.Close asChild>
              <button type="button" className="action w-full" onClick={() => add(piece.slug)}>
                <ShoppingBag />
                {t("addToBag")}
              </button>
            </Dialog.Close>
            <Dialog.Close asChild>
              <Link
                to="/checkout"
                search={{ piece: piece.slug }}
                className="flex justify-center items-center gap-2 mt-4 text-sm"
              >
                <WhatsAppIcon size={17} />
                {t("checkout")}
              </Link>
            </Dialog.Close>
            <Dialog.Close asChild>
              <Link to="/product/$slug" params={{ slug: piece.slug }} className="text-link mt-5">
                {t("details")}
                <ArrowRight className="rtl:rotate-180" />
              </Link>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
