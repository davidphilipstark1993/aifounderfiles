type PubData = { status?: string; draft?: boolean; publishDate?: Date | string; earlyRead?: boolean };
export function effectiveStatus(data: PubData): 'draft' | 'scheduled' | 'published' | 'retired' | string;
export function londonDayStart(date: Date | string): Date;
export function isLive(collection: string, data: PubData, now?: Date): boolean;
export function isTeaser(collection: string, data: PubData, now?: Date): boolean;
