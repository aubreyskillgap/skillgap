"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { Loader2, ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { AuthLayout } from "../_components/auth-layout";
import { useForgotPassword, useVerifyOtp, useResetPassword } from "@/hooks/api/queries/use-password-recovery";

const EmailSchema = z.object({
  email: z.string().email({ message: "Please enter a valid email address." }),
});

const OtpSchema = z.object({
  otp: z.string().length(6, { message: "OTP must be exactly 6 characters." }),
});

const PasswordSchema = z.object({
  newPassword: z.string()
    .min(8, { message: "Password must be at least 8 characters." })
    .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&.])[A-Za-z\d@$!%*?&.]{8,}$/, {
      message: "Password must contain uppercase, lowercase, number, and special character.",
    }),
  confirmPassword: z.string(),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Passwords do not match.",
  path: ["confirmPassword"],
});

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [userEmail, setUserEmail] = React.useState("");
  const [userOtp, setUserOtp] = React.useState("");
  
  const [countdown, setCountdown] = React.useState(0);

  const { mutateAsync: sendOtp, isPending: isSending } = useForgotPassword();
  const { mutateAsync: verifyOtp, isPending: isVerifying } = useVerifyOtp();
  const { mutateAsync: resetPassword, isPending: isResetting } = useResetPassword();

  // Timer logic for OTP resend
  React.useEffect(() => {
    let timer: NodeJS.Timeout;
    if (countdown > 0) {
      timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [countdown]);

  const handleSendOtp = async (email: string) => {
    try {
      await sendOtp({ email });
      setUserEmail(email);
      setCountdown(60);
      setStep(2);
    } catch (error) {
      // Error handled by hook toast
    }
  };

  const handleResendOtp = async () => {
    if (countdown > 0) return;
    try {
      await sendOtp({ email: userEmail });
      setCountdown(60);
    } catch (error) {
      // Error handled by hook toast
    }
  };

  const handleVerifyOtp = async (otp: string) => {
    try {
      await verifyOtp({ email: userEmail, otp });
      setUserOtp(otp);
      setStep(3);
    } catch (error) {
      // Error handled by hook toast
    }
  };

  const handleResetPassword = async (newPassword: string) => {
    try {
      await resetPassword({ email: userEmail, otp: userOtp, newPassword });
      router.push("/auth/login");
    } catch (error) {
      // Error handled by hook toast
    }
  };

  return (
    <AuthLayout
      header={
        <>
          <div className="text-2xl font-medium tracking-tight">
            {step === 1 && "Reset Password"}
            {step === 2 && "Verify OTP"}
            {step === 3 && "Create New Password"}
          </div>
          <div className="mx-auto max-w-xl text-muted-foreground text-sm">
            {step === 1 && "Enter your email address and we'll send you a code to reset your password."}
            {step === 2 && `Enter the 6-digit code sent to ${userEmail}. Code expires in 10 minutes.`}
            {step === 3 && "Please enter your new password below."}
          </div>
        </>
      }
    >
      {step === 1 && (
        <EmailStep onSubmit={handleSendOtp} isPending={isSending} />
      )}
      
      {step === 2 && (
        <OtpStep 
          onSubmit={handleVerifyOtp} 
          isPending={isVerifying} 
          onResend={handleResendOtp}
          countdown={countdown}
          isResending={isSending}
        />
      )}
      
      {step === 3 && (
        <PasswordStep onSubmit={handleResetPassword} isPending={isResetting} />
      )}

      {step === 1 && (
        <div className="mt-6 text-center">
          <Button asChild variant="link" className="text-muted-foreground text-xs font-normal">
            <Link href="/auth/login" className="flex items-center gap-2">
              <ArrowLeft className="w-3 h-3" /> Back to Login
            </Link>
          </Button>
        </div>
      )}
    </AuthLayout>
  );
}

// --- Step 1 Component ---
function EmailStep({ onSubmit, isPending }: { onSubmit: (email: string) => void, isPending: boolean }) {
  const form = useForm<z.infer<typeof EmailSchema>>({
    resolver: zodResolver(EmailSchema),
    defaultValues: { email: "" },
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((data) => onSubmit(data.email))} className="space-y-4">
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email Address</FormLabel>
              <FormControl>
                <Input type="email" placeholder="you@example.com" autoComplete="email" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button className="w-full" type="submit" disabled={isPending}>
          {isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
          {isPending ? "Sending..." : "Send Reset Link"}
        </Button>
      </form>
    </Form>
  );
}

// --- Step 2 Component ---
function OtpStep({ 
  onSubmit, 
  isPending, 
  onResend, 
  countdown, 
  isResending 
}: { 
  onSubmit: (otp: string) => void, 
  isPending: boolean,
  onResend: () => void,
  countdown: number,
  isResending: boolean
}) {
  const form = useForm<z.infer<typeof OtpSchema>>({
    resolver: zodResolver(OtpSchema),
    defaultValues: { otp: "" },
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((data) => onSubmit(data.otp))} className="space-y-4">
        <FormField
          control={form.control}
          name="otp"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Verification Code</FormLabel>
              <FormControl>
                <Input 
                  type="text" 
                  placeholder="Enter 6-digit code" 
                  maxLength={6}
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  {...field} 
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button className="w-full" type="submit" disabled={isPending}>
          {isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
          {isPending ? "Verifying..." : "Verify Code"}
        </Button>
        <div className="text-center mt-4">
          <Button 
            type="button" 
            variant="link" 
            onClick={onResend} 
            disabled={countdown > 0 || isResending}
            className="text-xs text-muted-foreground"
          >
            {isResending ? "Resending..." : countdown > 0 ? `Resend code in ${countdown}s` : "Didn't receive a code? Resend"}
          </Button>
        </div>
      </form>
    </Form>
  );
}

// --- Step 3 Component ---
function PasswordStep({ onSubmit, isPending }: { onSubmit: (password: string) => void, isPending: boolean }) {
  const form = useForm<z.infer<typeof PasswordSchema>>({
    resolver: zodResolver(PasswordSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((data) => onSubmit(data.newPassword))} className="space-y-4">
        <FormField
          control={form.control}
          name="newPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel>New Password</FormLabel>
              <FormControl>
                <Input type="password" placeholder="••••••••" autoComplete="new-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="confirmPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Confirm Password</FormLabel>
              <FormControl>
                <Input type="password" placeholder="••••••••" autoComplete="new-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button className="w-full" type="submit" disabled={isPending}>
          {isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
          {isPending ? "Resetting..." : "Reset Password"}
        </Button>
      </form>
    </Form>
  );
}
