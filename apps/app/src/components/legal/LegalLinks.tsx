import { Link } from "@tanstack/react-router";
import { Fragment } from "react";
import { LEGAL_PAGES } from "@/lib/legal";

/** Privacy · Terms · Copyright · Credits, for app footers. */
export function LegalLinks() {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      {LEGAL_PAGES.map((page, i) => (
        <Fragment key={page.to}>
          {i > 0 && <span className="text-hairline">·</span>}
          <Link to={page.to} className="text-muted hover:text-led-amber">
            {page.label}
          </Link>
        </Fragment>
      ))}
    </span>
  );
}
