import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      style={
        {
          // Ensure toasts are always visible with explicit colors
          "--normal-bg": "#ffffff",
          "--normal-border": "#000000",
          "--normal-text": "#000000",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
          description: "group-[.toast]:text-muted-foreground",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
          success: "!bg-green-50 !text-green-900 !border-green-600",
          error: "!bg-red-50 !text-red-900 !border-red-600",
          info: "!bg-blue-50 !text-blue-900 !border-blue-600",
        },
        style: {
          background: "#ffffff",
          color: "#000000",
          border: "2px solid #000000",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
