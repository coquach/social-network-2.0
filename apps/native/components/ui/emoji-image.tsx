import React from 'react';
import { Image, type ImageSourcePropType, Text } from 'react-native';

const EMOJI_ASSETS: Record<string, ImageSourcePropType> = {
  '👍': require('~/assets/emojis/1f44d.png'),
  '❤️': require('~/assets/emojis/2764.png'),
  '❤': require('~/assets/emojis/2764.png'),
  '😆': require('~/assets/emojis/1f606.png'),
  '😮': require('~/assets/emojis/1f62e.png'),
  '😢': require('~/assets/emojis/1f622.png'),
  '😡': require('~/assets/emojis/1f621.png'),
  '✨': require('~/assets/emojis/2728.png'),
  '😄': require('~/assets/emojis/1f604.png'),
  '😊': require('~/assets/emojis/1f60a.png'),
  '😐': require('~/assets/emojis/1f610.png'),
  '😨': require('~/assets/emojis/1f628.png'),
  '🤢': require('~/assets/emojis/1f922.png'),
  '😲': require('~/assets/emojis/1f632.png'),
  '😀': require('~/assets/emojis/1f600.png'),
  '😍': require('~/assets/emojis/1f60d.png'),
  '🙏': require('~/assets/emojis/1f64f.png'),
};

export function EmojiImage({
  emoji,
  size = 18,
}: {
  emoji: string;
  size?: number;
}) {
  const source = EMOJI_ASSETS[emoji];
  if (!source) {
    return <Text style={{ fontSize: size }}>{emoji}</Text>;
  }

  return (
    <Image
      source={source}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessible={false}
    />
  );
}
