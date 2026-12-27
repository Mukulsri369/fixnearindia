import { Link } from "@tanstack/react-router";
import { Mail, MapPin, Phone } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { SnowToggle } from "./SnowToggle";

const footerLinks = {
  company: [
    { label: "About", to: "/about" },
    { label: "Contact", to: "/contact" },
  ],
  legal: [
    { label: "Privacy", to: "/privacy" },
    { label: "Terms", to: "/terms" },
  ],
  technicians: [
    { label: "Register as Technician", to: "/register-technician" },
    { label: "Log in", to: "/auth" },
  ],
};

export function Footer() {
  return (
    <footer className="glass-footer relative z-10">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <Link
              to="/"
              aria-label="FixNear India home"
              className="group inline-flex items-center transition-opacity hover:opacity-95"
            >
              <BrandMark compact />
            </Link>
            <p className="mt-4 max-w-sm text-sm text-muted-foreground">
              Connecting Indian customers with trusted, verified electronics repair technicians nearby. Fast, reliable, and transparent.
            </p>
            <div className="mt-6 flex flex-col gap-2 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-primary/80" />
                <span>support@fixnear.in</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-primary/80" />
                <span>+91 80 1234 5678</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary/80" />
                <span>Bangalore, India</span>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold">Company</h3>
            <ul className="mt-4 space-y-2">
              {footerLinks.company.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="inline-block text-sm text-muted-foreground transition-all duration-200 hover:translate-x-0.5 hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold">Legal</h3>
            <ul className="mt-4 space-y-2">
              {footerLinks.legal.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="inline-block text-sm text-muted-foreground transition-all duration-200 hover:translate-x-0.5 hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold">Technicians</h3>
            <ul className="mt-4 space-y-2">
              {footerLinks.technicians.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="inline-block text-sm text-muted-foreground transition-all duration-200 hover:translate-x-0.5 hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-border/70 pt-8 text-sm text-muted-foreground sm:flex-row">
          <p>© {new Date().getFullYear()} FixNear India. All rights reserved.</p>
          <SnowToggle showLabel />
        </div>
      </div>
    </footer>
  );
}
