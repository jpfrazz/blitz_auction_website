/** Fields shared by every draft setup mode. */
export interface DraftSetupFormProps {
  draftName: string;
  password: string;
  onDraftNameChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
}
