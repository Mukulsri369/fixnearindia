import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { Menu, Wrench, User, LogOut, ShieldCheck } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";
import { SnowToggle } from "./SnowToggle";
import { LanguageToggle } from "./LanguageToggle";
import { BrandMark } from "./BrandMark";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserRole } from "@/lib/auth.functions";
import { isPendingTechnicianStatus } from "@/lib/request-view-rules";
import { NotificationBell } from "./NotificationBell";

const navLinks = [
  { label: "Home", to: "/" },
  { label: "About", to: "/about" },
  { label: "Contact", to: "/contact" },
];

export function Header() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { isAuthenticated, isLoading } = useAuth();
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data: roleData } = useQuery({
    queryKey: ["role"],
    queryFn: () => getCurrentUserRole(),
    enabled: isAuthenticated,
    staleTime: 30_000,
  });

  const isStaff = !!roleData?.isStaff || !!roleData?.isAdmin || !!roleData?.isSubAdmin;
  const isApprovedTech = !!roleData?.isTechnicianApproved;
  const isPendingTech =
    !isStaff &&
    !isApprovedTech &&
    isPendingTechnicianStatus(roleData?.technicianStatus ?? "none");

  const isActive = (to: string) => pathname === to;

  const handleSignOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/", replace: true });
    toast.success("Signed out");
  };

  return (
    <header className="glass fixed top-0 left-0 right-0 z-50">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          aria-label="FixNear India home"
          className="group inline-flex shrink-0 items-center transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
        >
          <BrandMark />
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className={`whitespace-nowrap shrink-0 rounded-lg px-3.5 py-2 text-sm font-medium transition-all duration-200 ${
                isActive(link.to)
                  ? "glass-pill text-foreground"
                  : "nav-link-underline text-muted-foreground hover:bg-primary/8 hover:text-foreground"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {isAuthenticated ? <NotificationBell /> : null}
          <LanguageToggle />
          <SnowToggle className="hidden sm:inline-flex" />
          <ThemeToggle />
          <div className="hidden items-center gap-2 md:flex">
            {isLoading ? null : isAuthenticated ? (
              <>
                {isStaff ? (
                  <Link to="/admin">
                    <Button variant="ghost" className="gap-2 whitespace-nowrap font-medium">
                      <ShieldCheck className="h-4 w-4" />
                      {roleData?.isAdmin ? "Admin" : "Sub-Admin"}
                    </Button>
                  </Link>
                ) : isApprovedTech ? (
                  <Link to="/available-jobs">
                    <Button variant="ghost" className="gap-2 whitespace-nowrap font-medium">
                      <Wrench className="h-4 w-4" /> Jobs
                    </Button>
                  </Link>
                ) : isPendingTech ? (
                  <Link to="/register-technician">
                    <Button variant="ghost" className="gap-2 whitespace-nowrap font-medium">
                      <Wrench className="h-4 w-4" /> Verification
                    </Button>
                  </Link>
                ) : null}
                <Link to="/dashboard">
                  <Button variant="ghost" className="gap-2 whitespace-nowrap font-medium">
                    <User className="h-4 w-4" /> Dashboard
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  className="gap-2 whitespace-nowrap font-medium"
                  onClick={handleSignOut}
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </Button>
              </>
            ) : (
              <>
                <Link to="/auth">
                  <Button variant="ghost" className="whitespace-nowrap font-medium">
                    Log in
                  </Button>
                </Link>
                <Link to="/register-technician">
                  <Button className="whitespace-nowrap font-medium shadow-md shadow-primary/20">
                    Register as Technician
                  </Button>
                </Link>
              </>
            )}
          </div>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild className="md:hidden">
              <Button variant="ghost" size="icon" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <div className="mt-2 mb-5">
                <BrandMark compact />
              </div>
              <div className="flex flex-col gap-2">
                {navLinks.map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={() => setOpen(false)}
                    className={`rounded-lg px-4 py-3 text-sm font-medium transition-colors ${
                      isActive(link.to)
                        ? "glass-pill text-foreground"
                        : "text-muted-foreground hover:bg-primary/8 hover:text-foreground"
                    }`}
                  >
                    {link.label}
                  </Link>
                ))}
                <div className="my-1 flex items-center justify-between px-2">
                  <span className="text-xs font-medium text-muted-foreground">Atmosphere</span>
                  <SnowToggle showLabel />
                </div>
                <hr className="my-2 border-border/70" />
                {isLoading ? null : isAuthenticated ? (
                  <>
                    {isStaff ? (
                      <Link to="/admin" onClick={() => setOpen(false)}>
                        <Button variant="outline" className="w-full justify-start font-medium">
                          <ShieldCheck className="mr-2 h-4 w-4" />
                          {roleData?.isAdmin ? "Admin Console" : "Staff Console"}
                        </Button>
                      </Link>
                    ) : isApprovedTech ? (
                      <Link to="/available-jobs" onClick={() => setOpen(false)}>
                        <Button variant="outline" className="w-full justify-start font-medium">
                          <Wrench className="mr-2 h-4 w-4" /> Available Jobs
                        </Button>
                      </Link>
                    ) : isPendingTech ? (
                      <Link to="/register-technician" onClick={() => setOpen(false)}>
                        <Button variant="outline" className="w-full justify-start font-medium">
                          <Wrench className="mr-2 h-4 w-4" /> Verification Status
                        </Button>
                      </Link>
                    ) : null}
                    <Link to="/dashboard" onClick={() => setOpen(false)}>
                      <Button variant="outline" className="w-full justify-start font-medium">
                        <User className="mr-2 h-4 w-4" /> Dashboard
                      </Button>
                    </Link>
                    <Button
                      variant="outline"
                      className="w-full justify-start font-medium"
                      onClick={() => {
                        setOpen(false);
                        handleSignOut();
                      }}
                    >
                      <LogOut className="mr-2 h-4 w-4" /> Sign out
                    </Button>
                  </>
                ) : (
                  <>
                    <Link to="/auth" onClick={() => setOpen(false)}>
                      <Button variant="outline" className="w-full justify-start font-medium">
                        Log in
                      </Button>
                    </Link>
                    <Link to="/register-technician" onClick={() => setOpen(false)}>
                      <Button className="w-full justify-start font-medium">
                        Register as Technician
                      </Button>
                    </Link>
                  </>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
