import { EpochMark } from "@/components/brand/EpochLogo";

/**
 * Capital-style load sequence: black screen, the Half-step mark strides in, one line
 * of copy, then the curtain lifts at about 1.3 s and the hero rises. Pure CSS so the page is
 * never stuck behind it; shown once per tab session and skipped entirely under
 * prefers-reduced-motion (rules in globals.css).
 */
export function IntroCurtain() {
  return (
    <>
      <script
        // Mark the session before paint so a reload skips the curtain.
        dangerouslySetInnerHTML={{
          __html:
            "try{if(sessionStorage.getItem('epoch-intro')){document.documentElement.dataset.introSeen='1'}else{sessionStorage.setItem('epoch-intro','1')}}catch(e){}",
        }}
      />
      <div className="epoch-curtain" aria-hidden>
        <div className="flex flex-col items-center gap-6">
          <EpochMark className="size-16 text-white" animate />
          <p className="epoch-curtain-line text-[15px] tracking-[-0.01em] text-[#8a94a3]">
            Every window, checkable
          </p>
        </div>
      </div>
    </>
  );
}
