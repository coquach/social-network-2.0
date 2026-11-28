import { AntDesign, Ionicons } from "@expo/vector-icons";
import {
  resolveCardInteraction,
  sanitizeActionUrl,
  useInlineCardActions,
  type AssistantShowCardAction,
} from "@repo/shared";
import React from "react";
import { ActivityIndicator, Image, Text, TouchableOpacity, View } from "react-native";

type AssistantCardsProps = {
  cards: AssistantShowCardAction[];
  onNavigate?: (path: string) => void;
};

export function AssistantCards({ cards, onNavigate }: AssistantCardsProps) {
  const { inlineStates, executeCardAction } = useInlineCardActions();

  if (!cards || cards.length === 0) return null;

  return (
    <View className="mt-2.5 gap-2 pt-1 border-t border-app-border/40">
      {cards.map((card) => {
        const { cardType, title, subtitle, imageUrl, actionUrl, actionLabel } = card.payload;
        const isMusic = cardType === "music";
        const safeActionUrl = sanitizeActionUrl(actionUrl, "native");
        const interaction = resolveCardInteraction(card);
        const isInlineTierA = interaction.interactionMode === "inline_tier_a";
        const inlineState = inlineStates[card.id] ?? { status: "idle" };

        const bodyContent = (
          <>
            <View className="h-10 w-10 rounded-lg overflow-hidden bg-app-primary/10 items-center justify-center mr-2.5 border border-app-border/60">
              {imageUrl ? (
                <Image source={{ uri: imageUrl }} className="h-full w-full" resizeMode="cover" />
              ) : (
                <>
                  {cardType === "profile" && <Ionicons name="person" size={18} color="#0ea5e9" />}
                  {cardType === "group" && <Ionicons name="people" size={18} color="#6366f1" />}
                  {cardType === "music" && <Ionicons name="musical-notes" size={18} color="#ec4899" />}
                  {cardType === "post" && <Ionicons name="document-text" size={18} color="#f59e0b" />}
                  {cardType === "emotion" && <Ionicons name="heart" size={18} color="#f43f5e" />}
                </>
              )}
            </View>

            <View className="flex-1">
              <Text
                className="text-xs font-semibold text-app-fg dark:text-app-fg-dark"
                numberOfLines={1}
              >
                {title}
              </Text>
              {subtitle ? (
                <Text
                  className="text-[11px] text-app-fg/60 dark:text-app-fg-dark/60 mt-0.5"
                  numberOfLines={1}
                >
                  {subtitle}
                </Text>
              ) : null}
            </View>
          </>
        );

        if (isInlineTierA) {
          return (
            <View
              key={card.id}
              className="flex-row items-center justify-between rounded-xl bg-app-surface/60 dark:bg-app-surface-dark/40 border border-app-border/70 p-2.5"
            >
              <TouchableOpacity
                activeOpacity={0.75}
                disabled={!safeActionUrl}
                accessibilityRole="button"
                accessibilityLabel={`${actionLabel || "Xem"} ${title}`}
                onPress={() => {
                  if (safeActionUrl) {
                    onNavigate?.(safeActionUrl);
                  }
                }}
                className="flex-row items-center flex-1 mr-2"
              >
                {bodyContent}
              </TouchableOpacity>

              {inlineState.status === "done" ? (
                <View className="flex-row items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 border border-emerald-500/30">
                  <Ionicons name="checkmark" size={12} color="#10b981" />
                  <Text className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    {inlineState.label || interaction.doneLabel || "Đã thực hiện"}
                  </Text>
                </View>
              ) : inlineState.status === "error" ? (
                <TouchableOpacity
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  onPress={() => {
                    void executeCardAction(card);
                  }}
                  className="flex-row items-center gap-1 rounded-lg border border-rose-400/60 bg-rose-500/10 px-2.5 py-1.5"
                >
                  <Ionicons name="refresh" size={12} color="#ef4444" />
                  <Text className="text-xs font-medium text-rose-500">Thử lại</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  activeOpacity={0.8}
                  disabled={inlineState.status === "executing"}
                  accessibilityRole="button"
                  onPress={() => {
                    void executeCardAction(card);
                  }}
                  className="flex-row items-center gap-1 rounded-lg bg-app-primary px-2.5 py-1.5"
                >
                  {inlineState.status === "executing" ? (
                    <>
                      <ActivityIndicator size="small" color="#ffffff" />
                      <Text className="text-xs font-medium text-white">Đang xử lý...</Text>
                    </>
                  ) : (
                    <Text className="text-xs font-medium text-white">{interaction.ctaLabel}</Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          );
        }

        return (
          <TouchableOpacity
            key={card.id}
            activeOpacity={0.8}
            disabled={!safeActionUrl}
            onPress={() => {
              if (safeActionUrl) {
                onNavigate?.(safeActionUrl);
              }
            }}
            className="flex-row items-center justify-between rounded-xl bg-app-surface/60 dark:bg-app-surface-dark/40 border border-app-border/70 p-2.5"
          >
            {/* Left: Thumbnail & Content */}
            <View className="flex-row items-center flex-1 mr-2">{bodyContent}</View>

            {/* Right: CTA button */}
            {safeActionUrl && (
              <View className="flex-row items-center gap-1 rounded-lg bg-app-primary px-2.5 py-1">
                <Text className="text-xs font-medium text-white">
                  {actionLabel || (isMusic ? "Nghe thử" : "Xem")}
                </Text>
                <AntDesign name="arrow-right" size={10} color="#ffffff" />
              </View>
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
