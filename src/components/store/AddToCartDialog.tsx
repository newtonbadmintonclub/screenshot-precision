import { useEffect, useState } from "react";
import { Loader2, Minus, Plus, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatShopifyPrice, type ShopifyProduct } from "@/lib/shopify";
import { useCartStore } from "@/stores/cartStore";
import { cn } from "@/lib/utils";

export function AddToCartDialog({
  product,
  open,
  onOpenChange,
}: {
  product: ShopifyProduct | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const addItem = useCartStore((s) => s.addItem);
  const isLoading = useCartStore((s) => s.isLoading);
  const variants = product?.node.variants.edges.map((e) => e.node) ?? [];
  const [variantId, setVariantId] = useState<string | null>(null);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (open) {
      setVariantId(variants.find((v) => v.availableForSale)?.id ?? null);
      setQty(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, product?.node.id]);

  if (!product) return null;
  const variant = variants.find((v) => v.id === variantId) ?? null;
  const hasChoices = variants.length > 1;
  const optionName = product.node.options[0]?.name ?? "Pilihan";

  async function handleAdd() {
    if (!variant || !product) return;
    const ok = await addItem({
      product,
      variantId: variant.id,
      variantTitle: variant.title,
      price: variant.price,
      quantity: qty,
      selectedOptions: variant.selectedOptions,
    });
    if (ok) {
      toast.success("Masuk keranjang", { description: `${product.node.title} × ${qty}`, position: "top-center" });
      onOpenChange(false);
    } else {
      toast.error("Gagal menambah ke keranjang. Coba lagi.", { position: "top-center" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-navy">{product.node.title}</DialogTitle>
          <DialogDescription>{product.node.description}</DialogDescription>
        </DialogHeader>
        {hasChoices && (
          <div>
            <p className="mb-2 text-sm font-semibold text-navy">{optionName}</p>
            <div className="flex flex-wrap gap-2">
              {variants.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  disabled={!v.availableForSale}
                  aria-pressed={variantId === v.id}
                  onClick={() => setVariantId(v.id)}
                  className={cn(
                    "h-10 min-w-12 rounded-lg px-3 text-sm font-semibold ring-1 transition-colors disabled:opacity-40",
                    variantId === v.id ? "bg-navy text-on-dark ring-navy" : "bg-card text-navy ring-border",
                  )}
                >
                  {v.selectedOptions[0]?.value ?? v.title}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" aria-label="Kurangi jumlah" onClick={() => setQty((q) => Math.max(1, q - 1))}>
              <Minus />
            </Button>
            <span className="w-8 text-center font-semibold" aria-label="Jumlah">{qty}</span>
            <Button variant="outline" size="icon" aria-label="Tambah jumlah" onClick={() => setQty((q) => Math.min(20, q + 1))}>
              <Plus />
            </Button>
          </div>
          {variant && <p className="font-display text-lg font-extrabold text-navy">{formatShopifyPrice(variant.price)}</p>}
        </div>
        <Button variant="cta" size="lg" className="w-full" disabled={!variant || isLoading} onClick={handleAdd}>
          {isLoading ? <Loader2 className="animate-spin" /> : <ShoppingCart />} Tambah ke Keranjang
        </Button>
      </DialogContent>
    </Dialog>
  );
}
