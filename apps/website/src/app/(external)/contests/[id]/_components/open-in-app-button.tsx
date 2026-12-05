'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

/**
 * H1 / RESEARCH OQ-1 (option b): the fallback page fires a best-effort
 * TWO-STEP scheme attempt because criterion #2 cannot be met by one mechanism:
 *
 *  1. canonical `skillgap://contests/<id>` — works on rebuilt builds (D-01 /
 *     the UI-SPEC's locked scheme string).
 *  2. after a short delay, the legacy shipped route
 *     `skillgap://components/contest/myContestDetails?contestId=<id>` — works
 *     on already-shipped v1.0.3 builds whose route tree predates
 *     `app/contests/[id]`.
 *
 * This intentionally diverges from the UI-SPEC's single locked scheme string;
 * the canonical attempt is first and the legacy attempt is best-effort (a
 * scheme launch backgrounds the browser, so the second attempt may not fire).
 * Only the validated `id` prop is interpolated into either target (T-06-07).
 */
export default function OpenInAppButton({ id }: { id: string }) {
  const [notice, setNotice] = useState(false);
  const firedRef = useRef(false);

  useEffect(() => {
    if (firedRef.current) return;
    firedRef.current = true;

    let legacyTimer: ReturnType<typeof setTimeout> | undefined;
    let noticeTimer: ReturnType<typeof setTimeout> | undefined;

    try {
      window.location.href = `skillgap://contests/${id}`;
      setNotice(true);
      legacyTimer = setTimeout(() => {
        window.location.href = `skillgap://components/contest/myContestDetails?contestId=${id}`;
      }, 600);
      noticeTimer = setTimeout(() => setNotice(false), 1500);
    } catch {
      // scheme navigation is best-effort; ignore failures
    }

    return () => {
      if (legacyTimer) clearTimeout(legacyTimer);
      if (noticeTimer) clearTimeout(noticeTimer);
    };
  }, [id]);

  const retry = () => {
    try {
      window.location.href = `skillgap://contests/${id}`;
      setNotice(true);
      setTimeout(() => setNotice(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <Button onClick={retry}>Open in app</Button>
      {notice && (
        <output className="text-grey-700 text-sm">
          {`Opening the Skillgap app…`}
        </output>
      )}
    </div>
  );
}
