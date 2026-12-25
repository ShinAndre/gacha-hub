/** The little of Node's Buffer that http.ts, settings.ts and costs-book.ts use; cheerio asks what is one. */
export class PhoneBuffer extends Uint8Array {
  static alloc(size: number): PhoneBuffer {
    return new PhoneBuffer(size)
  }
  static isBuffer(value: unknown): boolean {
    return value instanceof PhoneBuffer
  }
  toString(): string {
    return new TextDecoder().decode(this)
  }
  equals(other: Uint8Array): boolean {
    return this.length === other.length && this.every((b, i) => b === other[i])
  }
}
