import { TextCollapse } from '../text-collapse';

interface PostContentProps {
  text?: string | null;
  hasMedia?: boolean;
  className: string;
}

export function PostContent({ text, hasMedia = false, className }: PostContentProps) {
  return (
    <TextCollapse
      text={text}
      maxLength={hasMedia ? 225 : 400}
      truncateAtWordBoundary
      className={className}
      textClassName="wrap-break-word"
      buttonClassName="mt-1 text-sm"
    />
  );
}
