import LandingFooter from "@/components/landing/landing-footer";
import LandingHeader from "@/components/landing/landing-header";
import { Fragment } from "react";

export default function CodeOfConductPage() {
  return (
    <Fragment>
      <LandingHeader />
      <main className="pt-[144px] pb-20">
        <div className="landing-container max-w-4xl mx-auto p-4">
          <h1 className="text-3xl font-bold mb-6">SKILLGAP CODE OF CONDUCT</h1>

          <p className="mb-8 text-grey-700 text-lg leading-relaxed">
            At skillgap we want to create a completely non toxic user friendly
            ecosystem were gamers/ athletes can get rewarded doing what they love
            best.. At skillgap we have zero tolerance for racism or verbal abuse..
            no dishonesty.. or providing of false info.. no advertising in messages
            or chatbox.. creation of multiple accounts is also not allowed
          </p>

          <h2 className="text-2xl font-semibold mb-4"> HOW IT WORKS </h2>
          <p className="text-grey-700 text-lg leading-relaxed">
            Once the app is downloaded on your device you simply register/create an
            account.. fund your account to be able to create contests..post a
            challenge/contest on the arena or send invites privately using your
            unique skillgap ID..wait for a challenger to accept your contest.. go
            compete offline or play online on your preferred consoles or devices..
            report your score after the contest and receive your cashout
          </p>
        </div>
      </main>
      <LandingFooter />
    </Fragment>
  );
}
