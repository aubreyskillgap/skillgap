import LandingFooter from "@/components/landing/landing-footer";
import LandingHeader from "@/components/landing/landing-header";
import { Fragment } from "react";

export const metadata = {
  title: "Delete Account | Skillgap",
  description: "Request deletion of your Skillgap account and associated data.",
};

export default function DeleteAccountPage() {
  return (
    <Fragment>
      <LandingHeader />
      <main className="pt-[144px] pb-20">
        <div className="landing-container max-w-4xl mx-auto p-4">
          <h1 className="text-3xl font-bold mb-4">DELETE ACCOUNT & DATA</h1>
          <p className="mb-8 text-grey">Effective date: September 22, 2024</p>
          
          <section className="mb-10">
            <h2 className="text-2xl font-semibold mb-4">How to Request Account Deletion</h2>
            <p className="mb-4">
              At Skillgap, we value your privacy and give you full control over your data. If you wish to delete your account and all associated personal information, you can do so through the following methods:
            </p>
            
            <h3 className="text-xl font-semibold mb-2 mt-6">1. In-App Deletion (Recommended)</h3>
            <p className="mb-2">The fastest way to delete your account is directly through the Skillgap mobile app:</p>
            <ol className="list-decimal list-inside ml-4 space-y-1">
              <li>Open the Skillgap app on your mobile device.</li>
              <li>Navigate to your <strong>Profile</strong> tab.</li>
              <li>Tap the <strong>Settings</strong> icon (cogwheel) in the top right corner.</li>
              <li>Scroll to the bottom and tap <strong>Delete Account</strong>.</li>
              <li>Confirm your decision. Your account will be immediately deactivated and scheduled for deletion.</li>
            </ol>

            <h3 className="text-xl font-semibold mb-2 mt-6">2. Email Request</h3>
            <p className="mb-2">If you no longer have the app installed, you can request deletion via email:</p>
            <ul className="list-disc list-inside ml-4 space-y-1">
              <li>Send an email to <a href="mailto:mail@skillgap.co" className="text-blue-600 underline">mail@skillgap.co</a>.</li>
              <li>Subject line: <strong>Account Deletion Request</strong>.</li>
              <li>Please send this request from the <strong>email address associated with your Skillgap account</strong> so we can verify your identity.</li>
            </ul>
          </section>

          <section className="mb-10">
            <h2 className="text-2xl font-semibold mb-4">What Data is Deleted?</h2>
            <p className="mb-4">
              When you delete your account, Skillgap will permanently remove or anonymize the following information:
            </p>
            <ul className="list-disc list-inside ml-4 space-y-2">
              <li><strong>Profile Information:</strong> Your name, username, Skillgap tag, bio, and profile/cover photos.</li>
              <li><strong>Social Connections:</strong> Links to your Twitter, TikTok, Instagram, and other social media accounts.</li>
              <li><strong>Game History:</strong> Records of your past contests, wins, and losses will be anonymized.</li>
              <li><strong>Contact Information:</strong> Your email address and phone number will be scrubbed from our active marketing and user databases.</li>
            </ul>
          </section>

          <section className="mb-10">
            <h2 className="text-2xl font-semibold mb-4">Data Retention Policy</h2>
            <p className="mb-4">
              To comply with legal, financial, and regulatory requirements (especially regarding real-money contests), certain data may be retained for a specific period:
            </p>
            <ul className="list-disc list-inside ml-4 space-y-2">
              <li><strong>Financial Records:</strong> Transaction history and withdrawal records are kept for 7 years to comply with financial auditing and anti-money laundering (AML) laws.</li>
              <li><strong>Dispute Records:</strong> If you were involved in an active dispute, those records are retained until the dispute is fully resolved and for a period of up to 3 years thereafter for legal protection.</li>
              <li><strong>Security Logs:</strong> Basic server logs may be kept for a short period to prevent fraud and ensure platform security.</li>
            </ul>
            <p className="mt-4 italic">
              Note: Retained data is stored securely and is only accessed when required by law or for critical platform security. It is never used for marketing or tracking.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4 mt-8">Questions?</h2>
            <p className="mb-4">
              If you have any questions about our deletion process or how we handle your data, please contact our support team at <a href="mailto:mail@skillgap.co" className="text-blue-600 underline">mail@skillgap.co</a>.
            </p>
          </section>
        </div>
      </main>
      <LandingFooter />
    </Fragment>
  );
}
