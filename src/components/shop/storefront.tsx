"use client";

import { useEffect, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowRight, Check, CheckCircle2, CreditCard, Loader2, Mail, MapPin, Minus, Plus, Ruler, ShoppingBag, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { createShopOrder } from "@/server/actions/shop.actions";
import { formatPrice, isPresaleOpen, PRODUCTS, SHIRT_SIZES, type ProductId } from "@/lib/shop";
import { useShopStore } from "@/store/shop-store";
import shirtImage from "../../../info/Remera majane shabat v2.png";
import bottleImage from "../../../info/Botellas LAMROTH.png";
import towelImage from "../../../info/Toalla azul LAMROTH.png";
import styles from "./storefront.module.css";

const productImages = { remera: shirtImage, botella: bottleImage, toallon: towelImage };

export function Storefront({ open }: { open: boolean }) {
  const [cartOpen, setCartOpen] = useState(false);
  const [available, setAvailable] = useState(open);
  const items = useShopStore((state) => state.items);
  const quantity = items.reduce((total, item) => total + item.quantity, 0);

  useEffect(() => {
    void useShopStore.persist.rehydrate();
    const timer = setInterval(() => setAvailable(isPresaleOpen()), 30000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className={styles.shop}>
      <div className={styles.announcement}>
        <span className={styles.liveDot} />
        {available ? "PREVENTA ABIERTA" : "PREVENTA FINALIZADA"}
        <span className={styles.announcementDetail}>{available ? "PREVENTA ABIERTA · HASTA NUEVO AVISO" : "NO SE TOMAN PEDIDOS NUEVOS"}</span>
        <span className={styles.mobileDeadline}>{available ? "PREVENTA ABIERTA" : "PREVENTA CERRADA"}</span>
        <ArrowRight size={14} aria-hidden="true" />
      </div>
      <header className={styles.header}>
        <Link className={styles.brand} href="/" aria-label="Lamroth, inicio">
          <Image src="/productos/lamroth-mark.png" alt="" width={38} height={32} />
          LAMROTH<span className={styles.brandEdition}>MAJANÉ / 2026</span>
        </Link>
        <nav className={styles.nav} aria-label="Navegación principal">
          <a href="#productos">La colección</a>
          <a href="#preventa">La preventa</a>
        </nav>
        <a
          href="mailto:lhbekeff2026@gmail.com"
          className={styles.contactButton}
          title="Contacto por correo electrónico"
          aria-label="Enviar correo a lhbekeff2026@gmail.com"
        >
          <Mail size={15} aria-hidden="true" />
          <span>Contacto</span>
        </a>
        {available && <Dialog open={cartOpen} onOpenChange={setCartOpen}>
          <DialogTrigger asChild>
            <button className={styles.cartButton} aria-label={`Abrir carrito, ${quantity} productos`}>
              <ShoppingBag size={19} /><span className={styles.cartText}>Mi pedido</span>
              <span className={styles.cartCount}>{quantity}</span>
            </button>
          </DialogTrigger>
          <DialogContent className={styles.drawer}>
            <Cart available={available} onClose={() => setCartOpen(false)} />
          </DialogContent>
        </Dialog>}
      </header>

      <main>
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroTop}>
            <p className={styles.eyebrow}>LO QUE NOS UNE, SE LLEVA PUESTO.</p>
            <span className={styles.edition}>COLECCIÓN MAJANÉ 2026</span>
          </div>
          <h1 id="hero-title">La remera<br />de <span>Shabat.</span></h1>
          <div className={styles.heroImage}>
            <Image src={shirtImage} alt="Remera blanca de Shabat Lamroth: frente con logo y espalda con diseño de nombres formando las velas" priority sizes="100vw" />
          </div>
          <div className={styles.heroSticker} aria-label={available ? "Precio especial de preventa: 15.000 pesos" : "Preventa finalizada"}>
            {available ? <><span>DONACIÓN PREVENTA</span><strong>$15.000</strong><span>ABIERTA</span></> : <><span>MAJANÉ 2026</span><strong>PREVENTA</strong><span>FINALIZADA</span></>}
          </div>
          <div className={styles.heroBottom}>
            <p>{available ? <>No te podés quedar sin<br /><strong>la remera de Shabat.</strong></> : <>Gracias por ser parte<br /><strong>de Majané 2026.</strong></>}</p>
            {available && <a href="#productos" className={styles.primaryButton}>Quiero la mía <ArrowDown size={19} /></a>}
            <span className={styles.heroCaption}>NOMBRES QUE ENCIENDEN.<br />RECUERDOS QUE TE ACOMPAÑAN.</span>
          </div>
        </section>

        <div className={styles.ticker} aria-hidden="true">
          <span>MUCHO MÁS QUE UNA REMERA</span><span>✳</span><span>ES SER PARTE</span><span>✳</span><span>ES LAMROTH</span><span>✳</span><span>MUCHO MÁS QUE UNA REMERA</span>
        </div>

        <section id="productos" className={styles.collection} aria-labelledby="collection-title">
          <div className={styles.sectionHeading}>
            <div><p className={styles.eyebrow}>TRES PRODUCTOS. UNA MISMA IDENTIDAD.</p><h2 id="collection-title">Llevá Lamroth con vos.</h2></div>
            <p>{available ? <>Elegí tus favoritos.<br />Aprovechá el precio de preventa.</> : "La preventa finalizó. No se toman pedidos nuevos."}</p>
          </div>
          <div className={styles.productGrid}>
            {PRODUCTS.map((product, index) => <Product key={product.id} id={product.id} index={index} available={available} onCart={() => setCartOpen(true)} />)}
          </div>
        </section>

        <section id="preventa" className={styles.presale} aria-labelledby="presale-title">
          <div className={styles.presaleHeadline}>
            <p className={styles.eyebrow}>{available ? "AHORA ES EL MOMENTO." : "GRACIAS POR ACOMPAÑARNOS."}</p>
            <h2 id="presale-title">{available ? <>Preventa abierta.<br /><span>Hasta nuevo aviso.</span></> : <>Preventa finalizada.<br /><span>Gracias por ser parte.</span></>}</h2>
            <p>{available ? <>La preventa está abierta nuevamente.<br />Tu próximo recuerdo de Lamroth empieza acá.</> : "Ya no se reciben pedidos para la colección Majané 2026."}</p>
            {available && <a href="#productos" className={styles.darkButton}>Elegir mis productos <ArrowRight size={18} /></a>}
          </div>
          {available && <div className={styles.presaleFacts}>
            <div><span>01</span><div><h3>Elegí lo que va con vos.</h3><p>Remera, botellita o toallón. Podés combinar productos y talles en tu pedido.</p></div></div>
            <div><span>02</span><div><h3>Asegurá tu precio de preventa.</h3><p>Pagá con transferencia o Mercado Pago. Guardá el código de tu pedido.</p></div></div>
            <div><span>03</span><div><h3>Nos vemos en Lamroth.</h3><p>Entrega en sedes de Lamroth. La fecha y la coordinación del retiro se informarán próximamente.</p></div></div>
          </div>}
        </section>

        <section className={styles.faq} aria-labelledby="faq-title">
          <h2 id="faq-title">Antes de pedir.</h2>
          <div>
            <details><summary>¿Qué talles tiene la remera?</summary><p>Talles 6, 8, 10, 12, 14 y 16; S, M, L, XL y 2XL.</p></details>
            <details><summary>¿Puedo comprar varios productos y talles?</summary><p>La preventa finalizó y no se reciben pedidos nuevos.</p></details>
            <details><summary>¿Se puede elegir el color de la botella?</summary><p>No se elige color. La imagen muestra los acabados del producto. La botella es de aluminio, tiene 600 ml de capacidad y colgante de silicona negra.</p></details>
            <details><summary>¿Cómo recibo mi pedido?</summary><p>La entrega se realiza en sedes de Lamroth. La fecha y la coordinación del retiro se informarán próximamente. No se ofrece envío a domicilio.</p></details>
            <details><summary>¿Hasta cuándo puedo comprar en preventa?</summary><p>La preventa finalizó. No se pueden crear nuevos pedidos.</p></details>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <Link href="/" className={styles.footerBrand}>LAMROTH<span>LO QUE NOS UNE.</span></Link>
        <p>MAJANÉ 2026<br />Hecho para ser parte.</p>
        <Link href="/comprobante" className={styles.footerReceipt}>
          Cargar comprobante <ArrowRight size={15} />
        </Link>
        <a href="mailto:lhbekeff2026@gmail.com" className={styles.footerContact}>
          Contacto: lhbekeff2026@gmail.com
        </a>
        <span>© 2026 Lamroth</span>
      </footer>
    </div>
  );
}

function Product({ id, index, available, onCart }: { id: ProductId; index: number; available: boolean; onCart: () => void }) {
  const product = PRODUCTS.find((entry) => entry.id === id)!;
  const [size, setSize] = useState("");
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [sizeError, setSizeError] = useState(false);
  const add = useShopStore((state) => state.add);
  const descriptions = {
    remera: "Blanca. Con nuestros nombres, nuestra identidad y todo lo que nos une.",
    toallon: "El azul de Lamroth, también en tus días de sol. Toallón azul con identidad Majané 2026.",
  };
  function addProduct() {
    if (product.requiresSize && !size) { setSizeError(true); return; }
    add({ productId: id, size, quantity });
    onCart();
  }
  return (
    <article className={styles.product}>
      <div className={`${styles.productImage} ${styles[id]}`}>
        <span className={styles.productNumber}>0{index + 1}</span>
        <span className={styles.productTag}>{available ? (id === "remera" ? "LA PROTAGONISTA" : "DONACIÓN PREVENTA") : "PREVENTA CERRADA"}</span>
        <Image src={productImages[id]} alt={id === "remera" ? "Frente, espalda y detalle de la remera de Shabat" : product.name} sizes="(max-width: 760px) 100vw, 33vw" />
      </div>
      <div className={styles.productTitle}><h3>{product.name}</h3><strong>{formatPrice(product.priceCents)}</strong></div>
      {id !== "botella" && <p className={styles.productDescription}>{descriptions[id]}</p>}
      {available && product.requiresSize && <>
        <div className={styles.sizeGuideActions}>
          <span className={styles.sizeLabel}>Talle</span>
          <Dialog open={sizeGuideOpen} onOpenChange={setSizeGuideOpen}>
            <DialogTrigger asChild>
              <button type="button" className={styles.sizeGuideTrigger}>
                <Ruler size={14} aria-hidden="true" /> Guía de talles
              </button>
            </DialogTrigger>
            <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
              <DialogHeader>
                <p className="text-xs font-bold uppercase tracking-wide text-primary">LAMROTH HAKOL</p>
                <DialogTitle className="text-2xl font-bold uppercase">Guía de talles</DialogTitle>
                <DialogDescription>Remera de Shabat · Todas las medidas están expresadas en centímetros.</DialogDescription>
              </DialogHeader>
              <div className="-mx-4 overflow-x-auto px-4">
                <table className="w-full table-fixed overflow-hidden rounded-md border text-center text-[11px] sm:text-sm">
                  <colgroup>
                    <col className="w-[16%]" />
                    <col className="w-[21%]" />
                    <col className="w-[21%]" />
                    <col className="w-[21%]" />
                    <col className="w-[21%]" />
                  </colgroup>
                  <thead className="bg-primary text-primary-foreground">
                    <tr>
                      <th rowSpan={2} className="px-1 py-2 text-left sm:px-3">Talle</th>
                      <th colSpan={2} className="px-1 py-2 sm:px-3">Medidas</th>
                      <th colSpan={2} className="px-1 py-2 sm:px-3">Tolerancia (±)</th>
                    </tr>
                    <tr>
                      <th className="px-1 pb-2 sm:px-3">Ancho</th>
                      <th className="px-1 pb-2 sm:px-3">Alto</th>
                      <th className="px-1 pb-2 sm:px-3">Ancho</th>
                      <th className="px-1 pb-2 sm:px-3">Alto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {SHIRT_SIZE_GUIDE.map((measurement, index) => (
                      <tr key={measurement.size} className={index % 2 === 0 ? "bg-muted/60" : "bg-background"}>
                        <th scope="row" className="px-1 py-2.5 text-left font-semibold sm:px-3">{measurement.size}</th>
                        <td className="px-1 py-2.5 sm:px-3">{measurement.width}</td>
                        <td className="px-1 py-2.5 sm:px-3">{measurement.height}</td>
                        <td className="px-1 py-2.5 sm:px-3">{measurement.widthTolerance}</td>
                        <td className="px-1 py-2.5 sm:px-3">{measurement.heightTolerance}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                <p>La tolerancia indica cuánto puede variar cada medida. Compará las medidas con una remera que te quede cómoda.</p>
              </div>
            </DialogContent>
          </Dialog>
        </div>
        <fieldset className={styles.sizes} aria-describedby={sizeError ? "size-error" : undefined}>
          <legend className="sr-only">Elegí tu talle</legend>
          <div>{SHIRT_SIZES.map((option) => <label key={option} className={size === option ? styles.selectedSize : ""}>
            <input type="radio" name="shirt-size" value={option} checked={size === option} onChange={() => { setSize(option); setSizeError(false); }} /><span>{option}</span>
          </label>)}</div>
          {sizeError && <p id="size-error" role="alert" className={styles.error}>Elegí un talle para agregar la remera.</p>}
        </fieldset>
      </>}
      {available && <div className={styles.productActions}>
        <Quantity value={quantity} onChange={setQuantity} label={`Cantidad de ${product.name}`} />
        <button className={styles.addButton} onClick={addProduct}>{"Agregar al pedido"}<Plus size={18} /></button>
      </div>}
    </article>
  );
}

const SHIRT_SIZE_GUIDE = [
  { size: "S", width: 50, height: 70, widthTolerance: "2,50", heightTolerance: "3,50" },
  { size: "M", width: 53, height: 72, widthTolerance: "2,65", heightTolerance: "3,60" },
  { size: "L", width: 56, height: 74, widthTolerance: "2,80", heightTolerance: "3,70" },
  { size: "XL", width: 59, height: 76, widthTolerance: "2,95", heightTolerance: "3,80" },
  { size: "2XL", width: 62, height: 78, widthTolerance: "3,10", heightTolerance: "3,90" },
] as const;

function Quantity({ value, onChange, label, disabled = false }: { value: number; onChange: (value: number) => void; label: string; disabled?: boolean }) {
  return <div className={styles.quantity} role="group" aria-label={label}>
    <button type="button" title="Disminuir cantidad" aria-label={`Disminuir ${label}`} disabled={disabled || value <= 1} onClick={() => onChange(value - 1)}><Minus size={14} /></button>
    <output aria-live="polite">{value}</output>
    <button type="button" title="Aumentar cantidad" aria-label={`Aumentar ${label}`} disabled={disabled || value >= 99} onClick={() => onChange(value + 1)}><Plus size={14} /></button>
  </div>;
}

function Cart({ available, onClose }: { available: boolean; onClose: () => void }) {
  const router = useRouter();
  const { items, setQuantity, clear } = useShopStore();
  const [checkout, setCheckout] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const total = items.reduce((sum, item) => sum + PRODUCTS.find((product) => product.id === item.productId)!.priceCents * item.quantity, 0);
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      try {
        const result = await createShopOrder({
          buyerName: form.get("buyerName"), buyerEmail: form.get("buyerEmail"), buyerPhone: form.get("buyerPhone"), items,
        });
        if (!result.success) { setError(result.error); return; }
        clear();
        router.push(`/pedido/${result.code}`);
      } catch { setError("No pudimos conectar. Tu pedido sigue en el carrito. Volvé a intentar."); }
    });
  }
  return <>
    <DialogHeader className={styles.cartHeader}><DialogTitle>Tu pedido.</DialogTitle><DialogDescription>Precio especial de preventa · Lamroth 2026</DialogDescription></DialogHeader>
    {items.length === 0 ? <div className={styles.emptyCart}><ShoppingBag size={48} strokeWidth={1} /><h3>Tu próximo recuerdo te espera.</h3><p>Elegí tus favoritos de la colección.</p><button className={styles.primaryButton} onClick={onClose}>Ver productos <ArrowRight size={18} /></button></div> : <>
      <div className={styles.cartItems}>
        {items.map((item) => {
          const product = PRODUCTS.find((entry) => entry.id === item.productId)!;
          return <div key={`${item.productId}-${item.size}`} className={styles.cartItem}>
            <Image src={productImages[item.productId]} alt={product.name} width={90} height={90} />
            <div><h3>{product.name}</h3><p>{item.size ? `Talle ${item.size}` : item.productId === "toallon" ? "Azul" : "600 ml · Sin elección de color"}</p><Quantity value={item.quantity} disabled={isPending} onChange={(quantity) => setQuantity(item.productId, item.size, quantity)} label={product.name} /></div>
            <div className={styles.cartItemPrice}><strong>{formatPrice(product.priceCents * item.quantity)}</strong><button disabled={isPending} type="button" title="Quitar producto" aria-label={`Quitar ${product.name}${item.size ? ` talle ${item.size}` : ""}`} onClick={() => setQuantity(item.productId, item.size, 0)}><Trash2 size={17} /></button></div>
          </div>;
        })}
      </div>
      <div className={styles.cartTotal}><span>Total de preventa</span><strong>{formatPrice(total)}</strong></div>
      <p className={styles.cartDelivery}><MapPin size={17} />Entrega en sedes de Lamroth</p>
      {!available && <p className={styles.error} role="alert">La preventa finalizó. No se pueden crear pedidos nuevos.</p>}
      {!checkout ? <button className={styles.primaryButton} disabled={!available} onClick={() => setCheckout(true)}>Continuar con mi pedido <ArrowRight size={18} /></button> : <form onSubmit={submit} className={styles.checkoutForm}>
        <h3>Tus datos</h3>
        <label>Nombre y apellido<input name="buyerName" autoComplete="name" required minLength={3} maxLength={120} disabled={isPending} /></label>
        <label>Email<input name="buyerEmail" type="email" autoComplete="email" required disabled={isPending} /></label>
        <label>Celular<input name="buyerPhone" type="tel" autoComplete="tel" required minLength={6} maxLength={30} pattern={"[0-9\\s+\\(\\)\\-]+"} disabled={isPending} /></label>
        <p>Entrega en sedes de Lamroth. Fecha y coordinación del retiro a confirmar.</p>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <button className={styles.primaryButton} disabled={isPending || !available} type="submit">{isPending ? <><Loader2 size={18} className="animate-spin" />Guardando pedido…</> : <>Confirmar e ir al pago <ArrowRight size={18} /></>}</button>
        <span className={styles.securePayment}><CreditCard size={15} />Transferencia o Mercado Pago <Check size={14} /></span>
      </form>}
      <p className={styles.cartFootnote}><CheckCircle2 size={15} />Precios finales en pesos argentinos.</p>
    </>}
  </>;
}