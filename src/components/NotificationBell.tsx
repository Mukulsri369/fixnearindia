import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { getMyNotifications, markNotificationsRead } from "@/lib/notifications.functions";

function getNotificationLink(data: any) {
  if (data?.repair_request_id) {
    return { to: "/request/$id" as const, params: { id: String(data.repair_request_id) } };
  }
  if (data?.amc_request_id) {
    return { to: "/amc/$id" as const, params: { id: String(data.amc_request_id) } };
  }
  if (data?.tab === "inbox") {
    return { to: "/admin" as const, search: { tab: "inbox" as const } };
  }
  return null;
}

export function NotificationBell() {
  const fetchNotifications = useServerFn(getMyNotifications);
  const markRead = useServerFn(markNotificationsRead);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => fetchNotifications(),
    refetchInterval: 30000,
  });

  const items = data ?? [];
  const unread = items.filter((n: any) => !n.read).length;

  const handleOpenChange = async (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen && unread > 0) {
      try {
        await markRead({ data: {} });
        await queryClient.invalidateQueries({ queryKey: ["notifications"] });
      } catch {
        // Keep popover usable even if marking notifications read temporarily fails.
      }
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="group relative" aria-label="Notifications">
          <Bell className="h-5 w-5 transition-transform duration-200 group-hover:rotate-12 group-hover:scale-105" />
          {unread > 0 && (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 animate-in zoom-in-75 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="border-b px-4 py-3 text-sm font-semibold">Notifications</div>
        {items.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">You have no notifications yet.</p>
        ) : (
          <ScrollArea className="max-h-80">
            <ul className="divide-y">
              {items.map((n: any) => {
                const target = getNotificationLink(n.data);
                const content = (
                  <>
                    <p className="text-sm font-medium">{n.title}</p>
                    {n.body && <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {new Date(n.created_at).toLocaleString()}
                    </p>
                  </>
                );
                return (
                  <li key={n.id} className={n.read ? "" : "bg-accent/40"}>
                    {target ? (
                      "params" in target ? (
                        <Link
                          to={target.to}
                          params={target.params}
                          onClick={() => setOpen(false)}
                          className="block px-4 py-3 transition-colors hover:bg-accent/60"
                        >
                          {content}
                        </Link>
                      ) : (
                        <Link
                          to={target.to}
                          search={target.search}
                          onClick={() => setOpen(false)}
                          className="block px-4 py-3 transition-colors hover:bg-accent/60"
                        >
                          {content}
                        </Link>
                      )
                    ) : (
                      <div className="px-4 py-3">{content}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </ScrollArea>
        )}
      </PopoverContent>
    </Popover>
  );
}
