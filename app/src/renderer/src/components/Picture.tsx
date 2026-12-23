import { pictureCrop } from '../../../shared/portrait'
import { toImgUrl } from '../../../shared/imgUrl'

/** Picture of a character in a list: `face` for small squares and circles, `card` for the upright cards. */
export function Picture({
  url,
  shape,
  ...rest
}: { url: string; shape: 'face' | 'card' } & Omit<
  React.ComponentProps<'img'>,
  'src'
>): React.JSX.Element {
  const crop = pictureCrop(url)
  return <img alt="" {...rest} src={toImgUrl(url)} data-crop={crop && `${crop}-${shape}`} />
}
