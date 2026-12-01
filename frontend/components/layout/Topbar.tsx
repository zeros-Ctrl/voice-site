"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useZenMode } from "@/hooks/useZenMode";

export function Topbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { authenticated, authReady, openLoginModal } = useAuth();
  const { enterZenMode } = useZenMode();

  const isWallActive =
    pathname === "/" ||
    pathname === "/wall" ||
    pathname.startsWith("/tag/");
  const isComposeActive =
    pathname === "/compose" || pathname.startsWith("/edit/");
  const isAdminActive = pathname === "/admin";

  const handleAuthClick = () => {
    if (authenticated) {
      router.push("/admin");
    } else {
      openLoginModal();
    }
  };

  const authLabel = !authReady
    ? "访客浏览"
    : authenticated
      ? "管理员已登录"
      : "管理员登录";

  return (
    <header className="vc-topbar vc-glass">
      <div className="vc-topbar__inner">
        <Link href="/wall" className="vc-topbar__brand">
          <span className="vc-topbar__chime" aria-hidden="true">
            <svg viewBox="0 0 28 28" width="24" height="24" fill="none">
              <circle
                cx="14"
                cy="11"
                r="7.5"
                stroke="currentColor"
                strokeWidth="1.8"
                opacity="0.95"
              />
              <path
                d="M14 2V3.5M14 18.5V25.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <path
                d="M11.5 22.5L14 26L16.5 22.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M9.5 11.5C10.5 9 12.2 8 14 8"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                opacity="0.7"
              />
            </svg>
          </span>
          <span className="vc-topbar__brand-text">
            <strong>风铃音声墙</strong>
            <small>VOICE CHIMES · ORANGE PI 5</small>
          </span>
        </Link>

        <nav className="vc-topbar__nav" aria-label="主导航">
          <Link
            href="/wall"
            className={`vc-topbar__nav-link ${
              isWallActive ? "vc-topbar__nav-link--active" : ""
            }`.trim()}
          >
            标签墙
          </Link>
          <Link
            href="/compose"
            className={`vc-topbar__nav-link ${
              isComposeActive ? "vc-topbar__nav-link--active" : ""
            }`.trim()}
          >
            贴新标签
          </Link>
          <Link
            href="/admin"
            className={`vc-topbar__nav-link ${
              isAdminActive ? "vc-topbar__nav-link--active" : ""
            }`.trim()}
          >
            管理与状态
          </Link>
        </nav>

        <div className="vc-topbar__actions">
          <button
            type="button"
            className="vc-topbar__icon-pill"
            title="切换纯享背景视图"
            onClick={enterZenMode}
          >
            <span>纯享背景</span>
          </button>
          <button
            type="button"
            className={`vc-topbar__auth-pill ${
              authenticated ? "vc-topbar__auth-pill--admin" : ""
            }`.trim()}
            onClick={handleAuthClick}
          >
            <span className="vc-topbar__auth-dot" />
            <span>{authLabel}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
