import { useUiLanguage } from '../../uiLanguage'

export type Feedback = { kind: 'success' | 'error'; text: string; name?: string }

export default function TemplateFeedback({ feedback, id }: { feedback: Feedback | null; id?: string }) {
  const { t, message } = useUiLanguage()
  if (!feedback) return null
  const failed = feedback.kind === 'error'
  return <p id={id} className={'editor-feedback ' + feedback.kind} role={failed ? 'alert' : 'status'}>
    <img className="studio-icon" src={failed ? '/work-link-brand/icon_error.png' : '/work-link-brand/icon_done.png'} alt="" />{' '}
    {feedback.name === undefined ? message(feedback.text) : t(feedback.text, { name: feedback.name })}
  </p>
}
