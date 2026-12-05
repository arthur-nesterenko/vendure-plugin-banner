import { useLingui } from '@lingui/react/macro';
import { Button, Popover, PopoverContent, PopoverTrigger } from '@vendure/dashboard';
import { InfoIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Small (i) button that opens a short explanation. Click-based, so it also works with keyboard and touch. */
export function InfoHint({ children }: { children: ReactNode }) {
    const { t } = useLingui();
    return (
        <Popover>
            <PopoverTrigger
                render={
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5 text-muted-foreground"
                        aria-label={t`More information`}
                    />
                }
            >
                <InfoIcon className="h-4 w-4" />
            </PopoverTrigger>
            <PopoverContent className="w-80 text-sm">{children}</PopoverContent>
        </Popover>
    );
}
