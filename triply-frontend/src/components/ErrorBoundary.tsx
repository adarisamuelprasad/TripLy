import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, Home, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
    children: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
    public state: State = {
        hasError: false,
        error: null
    };

    public static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error("Uncaught error:", error, errorInfo);
    }

    public render() {
        if (this.state.hasError) {
            return (
                <div className="flex min-h-screen items-center justify-center bg-background p-4">
                    <div className="surface w-full max-w-lg p-8 text-center">
                        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
                            <AlertTriangle className="h-7 w-7" />
                        </div>
                        <h1 className="font-display text-2xl font-bold text-foreground">Something went wrong</h1>
                        <p className="mt-2 text-sm text-muted-foreground">
                            An unexpected error stopped this page from loading. Try reloading, or head back home.
                        </p>
                        {this.state.error && (
                            <details className="mt-5 rounded-lg border border-border bg-muted/50 p-3 text-left">
                                <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Technical details</summary>
                                <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words text-xs text-destructive">
                                    {this.state.error.toString()}
                                </pre>
                            </details>
                        )}
                        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
                            <Button onClick={() => window.location.reload()}>
                                <RotateCw /> Reload page
                            </Button>
                            <Button variant="outline" onClick={() => (window.location.href = '/')}>
                                <Home /> Return home
                            </Button>
                        </div>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;
