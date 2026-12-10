export const TRIAL_SEND_LIMIT=3;
export const TRIAL_RECIPIENT_LIMIT=2;
export function trialSendError(previousSends:number,recipientCount:number){
  if(previousSends>=TRIAL_SEND_LIMIT)return "Your three introductory signature requests have been used. Choose a subscription to send more.";
  if(recipientCount>TRIAL_RECIPIENT_LIMIT)return "Introductory requests support up to two recipients. Choose a paid plan for more.";
  return null;
}
export function trialRemaining(previousSends:number){return Math.max(0,TRIAL_SEND_LIMIT-previousSends)}
