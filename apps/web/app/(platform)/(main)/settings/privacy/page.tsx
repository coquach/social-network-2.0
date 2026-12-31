'use client';

import { useCurrentUser, useUpdateProfile, PrivacyLevel, MessagePrivacy, AiAssistantPolicy } from '@repo/shared';
import { Shield, Lock, Eye, CheckCircle2, ChevronLeft, Heart, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export default function PrivacySettingsPage() {
  const router = useRouter();
  const { data: user, isLoading } = useCurrentUser();
  const { mutateAsync: updateProfile, isPending } = useUpdateProfile();

  const settings = {
    profileVisibility: user?.privacySettings?.profileVisibility ?? PrivacyLevel.PUBLIC,
    friendListVisibility: user?.privacySettings?.friendListVisibility ?? PrivacyLevel.PUBLIC,
    messagePrivacy: user?.privacySettings?.messagePrivacy ?? MessagePrivacy.EVERYONE,
    aiPolicy: user?.privacySettings?.aiPolicy ?? AiAssistantPolicy.FULL,
    allowProactiveIntervention: user?.privacySettings?.allowProactiveIntervention === true,
  };
  const isSaveDisabled = !user || isPending;

  const handleUpdate = async <K extends keyof typeof settings>(
    key: K,
    value: (typeof settings)[K],
  ) => {
    if (isSaveDisabled) return;

    try {
      await updateProfile({
        privacySettings: { [key]: value },
      });
      toast.success('Đã cập nhật quyền riêng tư');
    } catch {
      toast.error('Lỗi khi cập nhật quyền riêng tư');
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-slate-200 mb-8 dark:bg-slate-700" />
        <div className="space-y-4">
          <div className="h-32 w-full animate-pulse rounded-2xl bg-slate-100 dark:bg-muted" />
          <div className="h-32 w-full animate-pulse rounded-2xl bg-slate-100 dark:bg-muted" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6 pb-20">
      <div className="mb-8 flex items-center gap-4">
        <Button 
          variant="ghost" 
          size="icon" 
          onClick={() => router.back()} 
          className="md:hidden shrink-0"
        >
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2 dark:text-foreground">
          <Shield className="h-6 w-6 text-sky-500" />
          Quyền riêng tư
        </h1>
      </div>

      <div className="space-y-6">
        {/* Profile Visibility */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:bg-card dark:border-border">
          <h2 className="mb-4 text-lg font-bold text-slate-800 flex items-center gap-2 dark:text-foreground">
            <Eye className="h-5 w-5 text-slate-400" />
            Ai có thể xem hồ sơ của bạn?
          </h2>
          <div className="space-y-3">
            {[
              { val: PrivacyLevel.PUBLIC, label: 'Mọi người', desc: 'Bất kỳ ai cũng có thể xem bài viết và thông tin của bạn.' },
              { val: PrivacyLevel.FRIENDS, label: 'Bạn bè', desc: 'Chỉ bạn bè mới có thể xem hồ sơ của bạn.' },
              { val: PrivacyLevel.PRIVATE, label: 'Chỉ mình tôi', desc: 'Khoá bảo vệ hồ sơ. Không ai ngoài bạn có thể xem.' },
            ].map((opt) => (
              <button
                key={opt.val}
                onClick={() => handleUpdate('profileVisibility', opt.val)}
                disabled={isSaveDisabled}
                className={cn(
                  "w-full flex items-start gap-4 rounded-xl border p-4 text-left transition-all",
                  settings.profileVisibility === opt.val 
                    ? "border-sky-500 bg-sky-50 dark:bg-sky-500/15 dark:border-sky-500/50"
                    : "border-slate-100 bg-white hover:border-sky-200 hover:bg-slate-50 dark:bg-card dark:border-border dark:hover:bg-slate-700 dark:hover:border-slate-600"
                )}
              >
                <div className="flex-1">
                  <div className="font-semibold text-slate-800 dark:text-foreground">{opt.label}</div>
                  <div className="text-sm text-slate-500 mt-1 dark:text-muted-foreground">{opt.desc}</div>
                </div>
                {settings.profileVisibility === opt.val && (
                  <CheckCircle2 className="h-5 w-5 text-sky-500 shrink-0" />
                )}
              </button>
            ))}
          </div>
        </section>

        {/* Friend List Visibility */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:bg-card dark:border-border">
          <h2 className="mb-4 text-lg font-bold text-slate-800 flex items-center gap-2 dark:text-foreground">
            <Shield className="h-5 w-5 text-slate-400" />
            Ai có thể xem danh sách bạn bè của bạn?
          </h2>
          <div className="space-y-3">
            {[
              { val: PrivacyLevel.PUBLIC, label: 'Mọi người', desc: 'Bất kỳ ai cũng có thể thấy bạn bè của bạn.' },
              { val: PrivacyLevel.FRIENDS, label: 'Bạn bè', desc: 'Chỉ bạn bè của bạn mới thấy danh sách này.' },
              { val: PrivacyLevel.PRIVATE, label: 'Chỉ mình tôi', desc: 'Chỉ bạn mới có thể xem danh sách bạn bè.' },
            ].map((opt) => (
              <button
                key={opt.val}
                onClick={() => handleUpdate('friendListVisibility', opt.val)}
                disabled={isSaveDisabled}
                className={cn(
                  "w-full flex items-start gap-4 rounded-xl border p-4 text-left transition-all",
                  settings.friendListVisibility === opt.val 
                    ? "border-sky-500 bg-sky-50 dark:bg-sky-500/15 dark:border-sky-500/50"
                    : "border-slate-100 bg-white hover:border-sky-200 hover:bg-slate-50 dark:bg-card dark:border-border dark:hover:bg-slate-700 dark:hover:border-slate-600"
                )}
              >
                <div className="flex-1">
                  <div className="font-semibold text-slate-800 dark:text-foreground">{opt.label}</div>
                  <div className="text-sm text-slate-500 mt-1 dark:text-muted-foreground">{opt.desc}</div>
                </div>
                {settings.friendListVisibility === opt.val && (
                  <CheckCircle2 className="h-5 w-5 text-sky-500 shrink-0" />
                )}
              </button>
            ))}
          </div>
        </section>

        {/* Message Privacy */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:bg-card dark:border-border">
          <h2 className="mb-4 text-lg font-bold text-slate-800 flex items-center gap-2 dark:text-foreground">
            <Lock className="h-5 w-5 text-slate-400" />
            Ai có thể nhắn tin cho bạn?
          </h2>
          <div className="space-y-3">
            {[
              { val: MessagePrivacy.EVERYONE, label: 'Mọi người', desc: 'Bất kỳ ai cũng có thể gửi tin nhắn cho bạn.' },
              { val: MessagePrivacy.FRIENDS, label: 'Chỉ bạn bè', desc: 'Chỉ những người đã kết bạn mới có thể nhắn tin.' },
            ].map((opt) => (
              <button
                key={opt.val}
                onClick={() => handleUpdate('messagePrivacy', opt.val)}
                disabled={isSaveDisabled}
                className={cn(
                  "w-full flex items-start gap-4 rounded-xl border p-4 text-left transition-all",
                  settings.messagePrivacy === opt.val 
                    ? "border-sky-500 bg-sky-50 dark:bg-sky-500/15 dark:border-sky-500/50"
                    : "border-slate-100 bg-white hover:border-sky-200 hover:bg-slate-50 dark:bg-card dark:border-border dark:hover:bg-slate-700 dark:hover:border-slate-600"
                )}
              >
                <div className="flex-1">
                  <div className="font-semibold text-slate-800 dark:text-foreground">{opt.label}</div>
                  <div className="text-sm text-slate-500 mt-1 dark:text-muted-foreground">{opt.desc}</div>
                </div>
                {settings.messagePrivacy === opt.val && (
                  <CheckCircle2 className="h-5 w-5 text-sky-500 shrink-0" />
                )}
              </button>
            ))}
          </div>
        </section>

        {/* AI Assistant Privacy Policy */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:bg-card dark:border-border">
          <h2 className="mb-2 text-lg font-bold text-slate-800 flex items-center gap-2 dark:text-foreground">
            <Sparkles className="h-5 w-5 text-indigo-500" />
            Quyền riêng tư Trợ lý AI (Chatbot)
          </h2>
          <p className="text-sm text-slate-500 mb-4 dark:text-muted-foreground">
            Quyết định mức độ truy cập thông tin cá nhân và khả năng thực hiện thao tác tài khoản của Trợ lý AI.
          </p>
          <div className="space-y-3">
            {[
              {
                val: AiAssistantPolicy.FULL,
                label: 'Đầy đủ tính năng (Khuyên dùng)',
                desc: 'Cho phép AI tra cứu bài viết, nhóm, bạn bè và hỗ trợ tạo bài viết, tham gia nhóm khi bạn yêu cầu.',
              },
              {
                val: AiAssistantPolicy.RESTRICTED,
                label: 'Riêng tư tối đa',
                desc: 'AI chỉ trả lời kiến thức chung. Không đọc dữ liệu cá nhân của bạn và không thể thực hiện bất kỳ thao tác nào.',
              },
            ].map((opt) => (
              <button
                key={opt.val}
                onClick={() => handleUpdate('aiPolicy', opt.val)}
                disabled={isSaveDisabled}
                className={cn(
                  "w-full flex items-start gap-4 rounded-xl border p-4 text-left transition-all",
                  settings.aiPolicy === opt.val 
                    ? "border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/15 dark:border-indigo-500/50"
                    : "border-slate-100 bg-white hover:border-indigo-200 hover:bg-slate-50 dark:bg-card dark:border-border dark:hover:bg-slate-700 dark:hover:border-slate-600"
                )}
              >
                <div className="flex-1">
                  <div className="font-semibold text-slate-800 dark:text-foreground">{opt.label}</div>
                  <div className="text-sm text-slate-500 mt-1 dark:text-muted-foreground">{opt.desc}</div>
                </div>
                {settings.aiPolicy === opt.val && (
                  <CheckCircle2 className="h-5 w-5 text-indigo-500 shrink-0" />
                )}
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:bg-card dark:border-border">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-foreground">
                <Heart aria-hidden="true" className="h-5 w-5 shrink-0 text-indigo-500" />
                <label htmlFor="proactive-ai">Hỗ trợ chủ động từ AI</label>
              </h2>
              <p id="proactive-ai-description" className="mt-2 text-sm text-slate-500 dark:text-muted-foreground">
                Cho phép hệ thống gửi gợi ý chăm sóc tinh thần khi phát hiện dấu hiệu căng thẳng.
                Khi bật, AI có thể hỗ trợ chọn bài tập phù hợp và dịch vụ AI bên thứ ba có thể xử lý
                ngữ cảnh để chọn tài nguyên hỗ trợ. Bạn vẫn có thể trò chuyện với Trợ lý AI khi tắt mục này.
              </p>
            </div>
            <Switch
              id="proactive-ai"
              aria-describedby="proactive-ai-description"
              className="mt-1"
              checked={settings.allowProactiveIntervention}
              disabled={isSaveDisabled}
              onCheckedChange={(value) => handleUpdate('allowProactiveIntervention', value)}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
