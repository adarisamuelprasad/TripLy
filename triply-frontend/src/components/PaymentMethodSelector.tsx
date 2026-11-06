import { Wallet, CreditCard, Banknote, Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface PaymentMethodSelectorProps {
    selectedMethod: string;
    onSelect: (method: string) => void;
}

const methods = [
    { id: "CASH", name: "Cash", icon: Banknote, description: "Pay the driver directly at pickup" },
    { id: "STRIPE", name: "Card", icon: CreditCard, description: "Pay securely online via Stripe" },
    { id: "NETBANKING", name: "Netbanking", icon: Wallet, description: "Direct bank transfer" },
];

const PaymentMethodSelector = ({ selectedMethod, onSelect }: PaymentMethodSelectorProps) => (
    <div role="radiogroup" aria-label="Payment method" className="grid gap-3 py-4">
        {methods.map((method) => {
            const Icon = method.icon;
            const isSelected = selectedMethod === method.id;
            return (
                <button
                    key={method.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => onSelect(method.id)}
                    className={cn(
                        "flex w-full items-center gap-4 rounded-xl border bg-card p-4 text-left shadow-sm transition-all",
                        "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15",
                        isSelected
                            ? "border-primary ring-1 ring-primary bg-primary/5"
                            : "border-border hover:border-primary/40 hover:bg-muted/40",
                    )}
                >
                    <div
                        className={cn(
                            "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors",
                            isSelected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                        )}
                    >
                        <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="font-semibold text-foreground">{method.name}</p>
                        <p className="text-xs text-muted-foreground">{method.description}</p>
                    </div>
                    <span
                        className={cn(
                            "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                            isSelected ? "border-primary bg-primary text-primary-foreground" : "border-input",
                        )}
                    >
                        {isSelected && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                </button>
            );
        })}
    </div>
);

export default PaymentMethodSelector;
