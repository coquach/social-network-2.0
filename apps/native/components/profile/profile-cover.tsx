import { Image, View } from 'react-native';
import Svg, {
  Defs,
  Ellipse,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

const ringRadii = Array.from({ length: 15 }, (_, index) => 17.5 + index * 31);

export function ProfileCover({ uri }: { uri?: string | null }) {
  return (
    <View className="h-52 w-full overflow-hidden">
      {uri ? (
        <>
          <Image source={{ uri }} className="h-full w-full" resizeMode="cover" />
          <View className="absolute inset-0 bg-black/12 dark:bg-black/30" />
        </>
      ) : (
        <ProfileCoverPlaceholder />
      )}
    </View>
  );
}

export function ProfileCoverPlaceholder() {
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 400 208"
      preserveAspectRatio="none"
      accessible={false}
    >
      <Defs>
        <LinearGradient
          id="cover-base"
          x1="5"
          y1="-8"
          x2="395"
          y2="216"
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor="#a5f3fc" />
          <Stop offset="0.58" stopColor="#e0f2fe" />
          <Stop offset="1" stopColor="#c7d2fe" />
        </LinearGradient>
        <RadialGradient id="cover-sky" cx="82%" cy="0%" rx="78%" ry="95%">
          <Stop offset="0" stopColor="#bae6fd" />
          <Stop offset="1" stopColor="#bae6fd" stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="cover-cyan" cx="15%" cy="20%" rx="66%" ry="62%">
          <Stop offset="0" stopColor="#ecfeff" />
          <Stop offset="1" stopColor="#ecfeff" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={400} height={208} fill="url(#cover-base)" />
      <Rect width={400} height={208} fill="url(#cover-sky)" />
      <Rect width={400} height={208} fill="url(#cover-cyan)" />
      {ringRadii.map((radius) => (
        <Ellipse
          key={radius}
          cx={336}
          cy={291.2}
          rx={radius}
          ry={radius * 0.87}
          fill="none"
          stroke="#fff"
          strokeOpacity={0.4}
          strokeWidth={1}
        />
      ))}
    </Svg>
  );
}
