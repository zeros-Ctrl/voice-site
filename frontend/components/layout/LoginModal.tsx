"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";

export function LoginModal() {
  const { loginModalOpen, closeLoginModal, login } = useAuth();
  const { toast } = useToast();

  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!loginModalOpen) return;
    setPassword("");
    setError("");
    setSubmitting(false);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [loginModalOpen]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(password);
      toast("管理员登录成功");
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={loginModalOpen} title="管理员登录" onClose={closeLoginModal}>
      <p className="vc-muted vc-login-modal__desc">
        登录后可以贴新文字标签、修改或删除标签，并触发香橙派语音模型合成。
      </p>
      <form className="vc-login-modal__form" onSubmit={handleSubmit}>
        <label className="vc-login-modal__field">
          <span>管理员密码</span>
          <input
            ref={inputRef}
            type="password"
            placeholder="请输入管理员密码"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        {error ? <div className="vc-form-error">{error}</div> : null}

        <div className="vc-login-modal__actions">
          <Button variant="ghost" onClick={closeLoginModal}>
            取消
          </Button>
          <Button variant="primary" type="submit" disabled={submitting}>
            {submitting ? "登录中…" : "确认登录"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
