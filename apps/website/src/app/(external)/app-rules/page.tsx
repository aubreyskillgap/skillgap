import LandingFooter from "@/components/landing/landing-footer";
import LandingHeader from "@/components/landing/landing-header";
import { Fragment } from "react";

export default function AppRulesPage() {
  return (
    <Fragment>
      <LandingHeader />
      <main className="pt-[144px] pb-20">
        <div className="landing-container max-w-4xl mx-auto p-4">
          <h1 className="text-3xl font-bold mb-6">App rules</h1>

          <ul className="list-disc list-inside mb-4 space-y-6 text-grey-700">
            <li className="leading-relaxed">
              <strong className="text-black block mb-1">Reporting results</strong>
              after a contest is created players have a 2hour
              timeframe to play the match .. should a match go unreported after
              2hours it will be considered a no contest.l and will not reflect on
              the players record, funds will also be returned to individual
              accounts..immediately a match result is reported by one user the other
              user has 30minutes to verify this or open a dispute.. failure to do
              this will result in the system automatically handling verification..
              if you report a score before the match has ended a dispute will be
              opened
            </li>
            <li className="leading-relaxed">
              <strong className="text-black block mb-1">Disputes</strong>
              at skillgap.co we want to make contests as transparent as
              possible, to do this we have an organized support team handling
              disputes.. anytime a dispute is opened players must present evidence
              to back their claims.. such as videos & images.. leave the contest
              immediately you notice a rule has been broken.. any user providing
              fake information in disputes will receive a penalty or ban
            </li>

            <li className="leading-relaxed">
              <strong className="text-black block mb-1">Disconnections</strong>
              no forfeit win will be avoided for a disconnection in
              an online contest.. immediately you notice lags exit the contest as
              prior to an advantage from your opponent.. if you exit the match
              halfway in you will lose the contest.. it is advisable to play with
              the best possible network. For offline modes a disconnection will
              result in players playing out the remaining time left with mutual
              advantage
            </li>

            <li className="leading-relaxed">
              <strong className="text-black block mb-1">Draws</strong>
              in situations contests end in a draw eg a FIFA match players
              shoulf go into extra time or simple restart the match… this applies to
              both offline and online modes
            </li>
          </ul>
        </div>
      </main>
      <LandingFooter />
    </Fragment>
  );
}
