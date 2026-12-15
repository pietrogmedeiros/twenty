import { Module } from '@nestjs/common';

import { CalendarModule } from 'src/modules/calendar/calendar.module';
import { ConnectedAccountModule } from 'src/modules/connected-account/connected-account.module';
import { MessagingModule } from 'src/modules/messaging/messaging.module';
import { PrecaturChatModule } from 'src/modules/precatur-chat/precatur-chat.module';
import { PrecaturCommercialPendingModule } from 'src/modules/precatur-commercial-pending/precatur-commercial-pending.module';
import { PrecaturContactDateModule } from 'src/modules/precatur-contact-date/precatur-contact-date.module';
import { PrecaturDireitoCreditorioModule } from 'src/modules/precatur-direito-creditorio/precatur-direito-creditorio.module';
import { PrecaturDocumentReminderModule } from 'src/modules/precatur-document-reminders/precatur-document-reminder.module';
import { PrecaturDocumentsModule } from 'src/modules/precatur-documents/precatur-documents.module';
import { PrecaturFollowUpModule } from 'src/modules/precatur-follow-up/precatur-follow-up.module';
import { PrecaturPaymentAlertsModule } from 'src/modules/precatur-payment-alerts/precatur-payment-alerts.module';
import { PrecaturNotificationModule } from 'src/modules/precatur-notifications/precatur-notification.module';
import { PrecaturStageEntryModule } from 'src/modules/precatur-stage-entry/precatur-stage-entry.module';
import { OnboardingInviteSuggestionsModule } from 'src/modules/onboarding-invite-suggestions/onboarding-invite-suggestions.module';
import { WorkflowModule } from 'src/modules/workflow/workflow.module';
import { WorkspaceMemberModule } from 'src/modules/workspace-member/workspace-member.module';

@Module({
  imports: [
    MessagingModule,
    CalendarModule,
    ConnectedAccountModule,
    OnboardingInviteSuggestionsModule,
    PrecaturChatModule,
    PrecaturCommercialPendingModule,
    PrecaturContactDateModule,
    PrecaturDireitoCreditorioModule,
    PrecaturDocumentReminderModule,
    PrecaturDocumentsModule,
    PrecaturFollowUpModule,
    PrecaturPaymentAlertsModule,
    PrecaturNotificationModule,
    PrecaturStageEntryModule,
    WorkflowModule,
    WorkspaceMemberModule,
  ],
  providers: [],
  exports: [],
})
export class ModulesModule {}
