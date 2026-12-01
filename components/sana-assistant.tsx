"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getServicePrice } from "@/lib/service-prices";

const SanaChatBody = dynamic(() => import("./sana-chat-body").then(module => module.SanaChatBody), {
  loading: () => <p className="sana-safety-note" role="status">لحظة، نفتح المحادثة…</p>,
});

export function SanaAssistant() {
  const pathname = usePathname();
  const pathSlug = pathname.startsWith("/services/") ? pathname.split("/")[2] : undefined;
  const contextSlug = pathSlug && getServicePrice(pathSlug) ? pathSlug : undefined;
  const [open, setOpen] = useState(false);
  const [showHint, setShowHint] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setShowHint(false), 9000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    document.body.classList.toggle("sana-chat-open", open);
    return () => document.body.classList.remove("sana-chat-open");
  }, [open]);

  return (
    <div className={`sana-assistant${open ? " is-open" : ""}`} dir="rtl">
      {!open && showHint && !contextSlug ? (
        <button className="sana-hint" type="button" onClick={() => { setOpen(true); setShowHint(false); }}>
          <b>هلا، أنا سما</b>
          <span>أساعدك في الحجز ومعلومات الفحوصات</span>
        </button>
      ) : null}
      {!open ? (
        <button className="sana-launcher" type="button" aria-label="اسأل سما، مساعدة سما سكان" onClick={() => { setOpen(true); setShowHint(false); }}>
          <span className="sana-launcher-image"><Image src="/sana-assistant.webp" alt="" fill sizes="78px" /></span>
          <span className="sana-online-dot" aria-hidden="true" />
          <span className="sana-launcher-label">اسأل سما</span>
        </button>
      ) : (
        <section className="sana-panel" role="dialog" aria-label="محادثة سما، مساعدة سما سكان">
          <header className="sana-panel-header">
            <span className="sana-header-avatar">
              <Image src="/sana-assistant.webp" alt="سما، مساعدة سما سكان" fill sizes="56px" />
            </span>
            <span className="sana-header-copy">
              <b>سما</b>
              <small><i /> مساعدة سما سكان الذكية</small>
            </span>
            <button className="sana-close" type="button" onClick={() => setOpen(false)} aria-label="إغلاق المحادثة">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
            </button>
          </header>

          <SanaChatBody key={pathname} contextSlug={contextSlug} onClose={() => setOpen(false)} />
        </section>
      )}
    </div>
  );
}
