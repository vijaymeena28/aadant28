"use client";

// Sign-up ka doosra kadam — email pe aaya 6 ank ka code. Form ki jagah yeh box dikhta hai;
// "Change email" se wapas form (bhari hui details ke saath).
export function SignupCodeBox({
  email,
  code,
  onCode,
  onVerify,
  onResend,
  onChangeEmail,
  loading,
  resendIn,
}: {
  email: string;
  code: string;
  onCode: (code: string) => void;
  onVerify: () => void;
  onResend: () => void;
  onChangeEmail: () => void;
  loading: boolean;
  resendIn: number;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onVerify();
      }}
      className="space-y-4"
    >
      <div className="p-3 bg-[#EEF5FD] border border-[#D5E7FB] rounded-lg text-sm text-gray-700">
        We&apos;ve sent a 6-digit code to <b className="text-gray-900 break-all">{email}</b>
      </div>

      <div>
        <label htmlFor="signup-code" className="block text-sm font-medium text-gray-700 mb-1">
          Enter the code
        </label>
        <input
          id="signup-code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          required
          maxLength={6}
          value={code}
          onChange={(e) => onCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder="------"
          className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] focus:border-transparent text-lg text-center font-mono tracking-[0.5em]"
        />
        <p className="text-xs text-gray-500 mt-1">Didn&apos;t get it? Check your Spam folder too. The code works for 10 minutes.</p>
      </div>

      <button
        type="submit"
        disabled={loading || code.length !== 6}
        className="w-full py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg transition text-sm"
      >
        {loading ? "Please wait..." : "Verify & Create Account"}
      </button>

      <div className="flex items-center justify-between text-sm">
        <button
          type="button"
          onClick={onResend}
          disabled={loading || resendIn > 0}
          className="text-[#1E6FD9] hover:text-[#1558B0] disabled:text-gray-400 font-medium"
        >
          {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
        </button>
        <button type="button" onClick={onChangeEmail} disabled={loading} className="text-gray-600 hover:text-gray-900 font-medium">
          Change email
        </button>
      </div>
    </form>
  );
}
