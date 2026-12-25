// In place of src/main/images.ts: the Android side downloads and keeps the pictures (Pictures.java).
export type FetchBuf = (url: string) => Promise<Buffer>
export const characterImageUrls = (): string[] => []
export const forgetImageFailures = (): void => undefined
export const prefetchImages = async (): Promise<void> => undefined
