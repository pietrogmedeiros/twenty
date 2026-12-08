import { styled } from '@linaria/react';
import { type MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';
import { type ChangeEvent, useMemo, useRef } from 'react';

import { AttachmentRow } from '@/activities/files/components/AttachmentRow';
import { type Attachment } from '@/activities/files/types/Attachment';
import { type ActivityTargetableObject } from '@/activities/types/ActivityTargetableEntity';
import {
  type AttachmentWithFile,
  filterAttachmentsWithFile,
} from '@/activities/files/utils/filterAttachmentsWithFile';
import { type FieldMetadataItemOption } from '@/object-metadata/types/FieldMetadataItem';
import { FieldsWidgetGroupContainer } from '@/page-layout/widgets/fields/components/FieldsWidgetGroupContainer';
import { PrecaturDocumentFileLink } from '@/precatur-documents/components/PrecaturDocumentFileLink';
import { PRECATUR_DOCUMENT_LATER_NOTES } from '@/precatur-documents/constants/PrecaturDocumentLaterNotes';
import { type PrecaturDocumentSection } from '@/precatur-documents/constants/PrecaturDocumentSections';
import { type PrecaturDocumentRequirementContext } from '@/precatur-documents/hooks/usePrecaturDocumentRequirementContext';
import {
  getPrecaturAttachmentDocumentType,
  groupPrecaturDocumentsBySection,
} from '@/precatur-documents/utils/groupPrecaturDocumentsBySection';
import {
  getPrecaturDocumentRequirements,
  type PrecaturDocumentRequirement,
  type PrecaturDocumentRequirementState,
} from '@/precatur-documents/utils/getPrecaturDocumentRequirements';
import { isPrecaturAttachmentOnTargets } from '@/precatur-documents/utils/isPrecaturAttachmentOnTargets';
import { IconAlertTriangle, IconCheck, IconPlus } from 'twenty-ui/icon';
import { Button, LightIconButton } from 'twenty-ui/input';
import { themeCssVariables } from 'twenty-ui/theme-constants';

// "Outros": tipos exigidos por regra que não têm bloco próprio na tela
type Area = PrecaturDocumentSection['area'] | 'Outros';

const OTHERS_AREA: Area = 'Outros';

// Nome de cada área na tela (a chave fica igual nos blocos e nas regras)
const AREA_LABELS: Record<Area, MessageDescriptor> = {
  Comercial: msg`Commercial`,
  Jurídico: msg`Legal`,
  Outros: msg`Others`,
};

const OPTIONAL_REQUIREMENT: PrecaturDocumentRequirement = {
  state: 'optional',
  note: null,
};

type ChecklistRow = {
  value: string;
  label: string;
  area: Area;
  attachments: AttachmentWithFile[];
  requirement: PrecaturDocumentRequirement;
};

// Bloco de uma área (ex.: "Pré-análise" dentro de Jurídico)
type ChecklistSection = {
  key: string;
  title: string;
  rows: ChecklistRow[];
};

const StyledContainer = styled.div`
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[4]};
  padding: ${themeCssVariables.spacing[4]} ${themeCssVariables.spacing[6]}
    ${themeCssVariables.spacing[6]};
  width: 100%;
`;

const StyledFileInput = styled.input`
  display: none;
`;

// Faixa do topo: responde "o que falta para avançar?"
const StyledSummary = styled.div<{ isBlocked: boolean }>`
  align-items: flex-start;
  background: ${({ isBlocked }) =>
    isBlocked ? themeCssVariables.color.red3 : themeCssVariables.color.green3};
  border-radius: ${themeCssVariables.border.radius.md};
  color: ${({ isBlocked }) =>
    isBlocked ? themeCssVariables.color.red : themeCssVariables.color.green};
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[3]};
`;

const StyledSummaryText = styled.div`
  color: ${themeCssVariables.font.color.primary};
`;

const StyledGroup = styled.div`
  display: flex;
  flex-direction: column;
`;

const StyledGroupHeader = styled.div`
  align-items: baseline;
  border-bottom: 1px solid ${themeCssVariables.border.color.light};
  display: flex;
  justify-content: space-between;
  margin-bottom: ${themeCssVariables.spacing[1]};
  padding-bottom: ${themeCssVariables.spacing[2]};
`;

const StyledAreaName = styled.span`
  color: ${themeCssVariables.font.color.primary};
  font-size: ${themeCssVariables.font.size.lg};
  font-weight: ${themeCssVariables.font.weight.semiBold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
`;

const StyledGroupCount = styled.span`
  color: ${themeCssVariables.font.color.tertiary};
`;

const StyledRow = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  min-height: 36px;
`;

const StyledStatus = styled.span`
  align-items: center;
  display: flex;
  flex-shrink: 0;
  justify-content: center;
  width: 16px;
`;

// Círculo desenhado (cheio = trava a etapa; vazado = ainda não exigido)
const StyledDot = styled.svg<{ isBlocking: boolean }>`
  color: ${({ isBlocking }) =>
    isBlocking
      ? themeCssVariables.color.red
      : themeCssVariables.font.color.light};
  flex-shrink: 0;
`;

const StyledCheck = styled.span`
  color: ${themeCssVariables.color.green};
  display: flex;
`;

const StyledRowMain = styled.div`
  align-items: baseline;
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  gap: ${themeCssVariables.spacing[2]};
  min-width: 0;
`;

const StyledLabel = styled.span<{ isMuted: boolean }>`
  color: ${({ isMuted }) =>
    isMuted
      ? themeCssVariables.font.color.tertiary
      : themeCssVariables.font.color.primary};
`;

const StyledNote = styled.span<{ isBlocking: boolean }>`
  color: ${({ isBlocking }) =>
    isBlocking
      ? themeCssVariables.color.red
      : themeCssVariables.font.color.light};
  font-size: ${themeCssVariables.font.size.sm};
`;

const StyledRowRight = styled.div`
  align-items: center;
  display: flex;
  flex-shrink: 1;
  gap: ${themeCssVariables.spacing[1]};
  min-width: 0;
`;

const StyledFiles = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
`;

type UploadButtonProps = {
  documentType: string;
  isCompact: boolean;
  onUploadForType: (files: File[], documentType: string) => Promise<void>;
};

// O campo de arquivo é do próprio botão: o tipo já vai certo, sem perguntar
const UploadButton = ({
  documentType,
  isCompact,
  onUploadForType,
}: UploadButtonProps) => {
  const { t } = useLingui();
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);

    // Permite escolher o mesmo arquivo de novo depois
    event.target.value = '';

    if (files.length > 0) {
      onUploadForType(files, documentType);
    }
  };

  return (
    <>
      <StyledFileInput
        ref={inputRef}
        type="file"
        multiple
        onChange={handleFileChange}
      />
      {isCompact ? (
        <LightIconButton
          Icon={IconPlus}
          accent="tertiary"
          title={t`Attach another file`}
          onClick={() => inputRef.current?.click()}
        />
      ) : (
        <Button
          Icon={IconPlus}
          title={t`Attach`}
          size="small"
          variant="tertiary"
          onClick={() => inputRef.current?.click()}
        />
      )}
    </>
  );
};

const StatusIcon = ({ state }: { state: PrecaturDocumentRequirementState }) => (
  <StyledStatus>
    {state === 'filled' ? (
      <StyledCheck>
        <IconCheck size={16} />
      </StyledCheck>
    ) : (
      <StyledDot
        isBlocking={state === 'blocking'}
        width="10"
        height="10"
        viewBox="0 0 10 10"
        aria-hidden
      >
        <circle
          cx="5"
          cy="5"
          r="4.25"
          fill={state === 'blocking' ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </StyledDot>
    )}
  </StyledStatus>
);

type PrecaturDocumentChecklistProps = {
  // Calculado no FilesCard (que também usa os lugares ligados ao caso)
  requirementContext: PrecaturDocumentRequirementContext;
  attachments: Attachment[];
  // Onde o anexo precisa estar para contar (null = todos contam); os que estão
  // fora (ex.: só no próprio Pós-compra) aparecem à parte e não ficam verdes
  countedTargets: ActivityTargetableObject[] | null;
  isAttachmentsLoading: boolean;
  documentTypeOptions: FieldMetadataItemOption[];
  canUpload: boolean;
  onUploadForType: (files: File[], documentType: string) => Promise<void>;
};

// Precatur: aba Arquivos como lista de conferência. Uma linha por documento:
//   ✓ verde  = anexado (o arquivo aparece na mesma linha)
//   ● vermelho = falta e trava a próxima etapa (o único vermelho da tela)
//   ○ cinza  = falta, mas ainda não é exigido (diz quando passa a ser)
// No topo, o resumo do que falta, pelas mesmas regras que bloqueiam a etapa.
export const PrecaturDocumentChecklist = ({
  requirementContext,
  attachments,
  countedTargets,
  isAttachmentsLoading,
  documentTypeOptions,
  canUpload,
  onUploadForType,
}: PrecaturDocumentChecklistProps) => {
  const { i18n, t } = useLingui();

  // Só conta o que o servidor conta (mesmos lugares da análise); o resto fica
  // listado à parte, sem deixar a linha do documento verde
  const { attachmentsWithFile, uncountedAttachments } = useMemo(() => {
    const withFile = filterAttachmentsWithFile(attachments);

    if (countedTargets === null) {
      return { attachmentsWithFile: withFile, uncountedAttachments: [] };
    }

    return {
      attachmentsWithFile: withFile.filter((attachment) =>
        isPrecaturAttachmentOnTargets(attachment, countedTargets),
      ),
      uncountedAttachments: withFile.filter(
        (attachment) =>
          !isPrecaturAttachmentOnTargets(attachment, countedTargets),
      ),
    };
  }, [attachments, countedTargets]);

  const {
    groups,
    others,
    blockingSummary,
    blockingStageLabel,
    hasStagesAhead,
  } = useMemo(() => {
    const presentTypes = new Set(
      attachmentsWithFile
        .map((attachment) => getPrecaturAttachmentDocumentType(attachment))
        .filter(
          (documentType): documentType is string => documentType !== null,
        ),
    );

    const requirements = getPrecaturDocumentRequirements({
      documentTypes: documentTypeOptions.map((option) => option.value),
      presentTypes,
      rules: requirementContext.rules,
      stageFieldName: requirementContext.stageFieldName,
      stageOptions: requirementContext.stageOptions,
      currentStage: requirementContext.currentStage,
      analysisRecord: requirementContext.analysis,
      civilStatus: requirementContext.civilStatus,
      hasPrecatorioNumber: requirementContext.hasPrecatorioNumber,
      laterNotes: Object.fromEntries(
        Object.entries(PRECATUR_DOCUMENT_LATER_NOTES).map(
          ([documentType, note]) => [documentType, i18n._(note)],
        ),
      ),
    });

    const grouped = groupPrecaturDocumentsBySection(
      attachmentsWithFile,
      documentTypeOptions,
      requirements.requiredDocumentTypes,
    );

    const toRow = (
      item: {
        value: string;
        label: string;
        attachments: AttachmentWithFile[];
      },
      area: Area,
    ): ChecklistRow => ({
      value: item.value,
      label: item.label,
      area,
      attachments: item.attachments,
      requirement: requirements.byType.get(item.value) ?? OPTIONAL_REQUIREMENT,
    });

    // Um grupo por área, na ordem em que as áreas aparecem nos blocos, com os
    // blocos dela dentro; os exigidos sem bloco próprio vão para "Outros"
    const sectionsByArea = new Map<Area, ChecklistSection[]>();

    for (const section of grouped.sections) {
      sectionsByArea.set(section.area, [
        ...(sectionsByArea.get(section.area) ?? []),
        {
          key: section.key,
          title: section.title,
          rows: section.items.map((item) => toRow(item, section.area)),
        },
      ]);
    }

    const otherRows = grouped.requiredOthers.map((item) =>
      toRow(item, OTHERS_AREA),
    );

    // Resumo do topo a partir do que a regra exige (não das linhas da tela):
    // tipo exigido sem linha conhecida também aparece, em "Outros"
    const rowByType = new Map(
      [
        ...[...sectionsByArea.values()]
          .flat()
          .flatMap((section) => section.rows),
        ...otherRows,
      ].map((row) => [row.value, row]),
    );
    const labelByType = new Map(
      documentTypeOptions.map((option) => [option.value, option.label]),
    );
    const blockingLabelsByArea = new Map<Area, string[]>();

    for (const documentType of requirements.blockingDocumentTypes) {
      const row = rowByType.get(documentType);
      const area = row?.area ?? OTHERS_AREA;

      blockingLabelsByArea.set(area, [
        ...(blockingLabelsByArea.get(area) ?? []),
        row?.label ?? labelByType.get(documentType) ?? documentType,
      ]);
    }

    const areaOrder = [...sectionsByArea.keys(), OTHERS_AREA];

    return {
      groups: [...sectionsByArea.entries()],
      others: { rows: otherRows, attachments: grouped.others },
      blockingSummary: [...blockingLabelsByArea.entries()]
        .sort(
          ([areaA], [areaB]) =>
            areaOrder.indexOf(areaA) - areaOrder.indexOf(areaB),
        )
        .map(
          ([area, labels]) =>
            `${labels.join(', ')} (${i18n._(AREA_LABELS[area])})`,
        )
        .join('; '),
      blockingStageLabel: requirements.blockingStageLabel,
      hasStagesAhead: requirements.hasStagesAhead,
    };
  }, [attachmentsWithFile, documentTypeOptions, requirementContext, i18n]);

  // Resumo só com todas as consultas respondidas (regras, análise, negociação
  // e anexos): evita o verde "nada pendente" piscar antes da hora
  const isReady = requirementContext.isReady && !isAttachmentsLoading;

  const renderRow = (row: ChecklistRow) => {
    const { state, note } = row.requirement;
    const isFilled = state === 'filled';

    return (
      <StyledRow key={row.value}>
        <StatusIcon state={state} />
        <StyledRowMain>
          <StyledLabel isMuted={state === 'later' || state === 'optional'}>
            {row.label}
          </StyledLabel>
          {note !== null && (
            <StyledNote isBlocking={state === 'blocking'}>{note}</StyledNote>
          )}
        </StyledRowMain>
        <StyledRowRight>
          {isFilled && (
            <StyledFiles>
              {row.attachments.map((attachment) => (
                <PrecaturDocumentFileLink
                  key={attachment.id}
                  attachment={attachment}
                />
              ))}
            </StyledFiles>
          )}
          {canUpload && (
            <UploadButton
              documentType={row.value}
              isCompact={isFilled}
              onUploadForType={onUploadForType}
            />
          )}
        </StyledRowRight>
      </StyledRow>
    );
  };

  const renderGroupCount = (rows: ChecklistRow[]) => {
    const countedRows = rows.filter(
      (row) => row.requirement.state !== 'optional',
    );
    const filledCount = countedRows.filter(
      (row) => row.requirement.state === 'filled',
    ).length;
    const requiredCount = countedRows.length;

    return requiredCount > 0 ? (
      <StyledGroupCount>
        {t`${filledCount} of ${requiredCount} required`}
      </StyledGroupCount>
    ) : null;
  };

  return (
    <StyledContainer>
      {isReady && blockingSummary !== '' && blockingStageLabel !== null ? (
        <StyledSummary isBlocked>
          <IconAlertTriangle size={16} />
          <StyledSummaryText>
            <Trans>
              To move to <strong>{blockingStageLabel}</strong>, missing:{' '}
              {blockingSummary}.
            </Trans>
          </StyledSummaryText>
        </StyledSummary>
      ) : (
        isReady &&
        hasStagesAhead &&
        blockingStageLabel === null && (
          <StyledSummary isBlocked={false}>
            <IconCheck size={16} />
            <StyledSummaryText>
              {t`No pending documents for the next stages.`}
            </StyledSummaryText>
          </StyledSummary>
        )
      )}
      {groups.map(([area, sections]) => (
        <StyledGroup key={area}>
          <StyledGroupHeader>
            <StyledAreaName>{t(AREA_LABELS[area])}</StyledAreaName>
            {renderGroupCount(sections.flatMap((section) => section.rows))}
          </StyledGroupHeader>
          {sections.map((section) => (
            // Mesmo cartão das seções da aba Início: título + anexados/total
            <FieldsWidgetGroupContainer
              key={section.key}
              title={section.title}
              filledCount={
                section.rows.filter((row) => row.requirement.state === 'filled')
                  .length
              }
              totalCount={section.rows.length}
            >
              {section.rows.map(renderRow)}
            </FieldsWidgetGroupContainer>
          ))}
        </StyledGroup>
      ))}
      {(others.rows.length > 0 || others.attachments.length > 0) && (
        <StyledGroup>
          <StyledGroupHeader>
            <StyledAreaName>{t(AREA_LABELS[OTHERS_AREA])}</StyledAreaName>
            {renderGroupCount(others.rows)}
          </StyledGroupHeader>
          {others.rows.map(renderRow)}
          {others.attachments.map((attachment) => (
            <AttachmentRow
              key={attachment.id}
              attachment={attachment}
              documentTypeOptions={documentTypeOptions}
            />
          ))}
        </StyledGroup>
      )}
      {uncountedAttachments.length > 0 && (
        <StyledGroup>
          <StyledGroupHeader>
            <StyledAreaName>{t`Only on this record`}</StyledAreaName>
            <StyledGroupCount>
              {t`not counted for the stage rules`}
            </StyledGroupCount>
          </StyledGroupHeader>
          {uncountedAttachments.map((attachment) => (
            <AttachmentRow
              key={attachment.id}
              attachment={attachment}
              documentTypeOptions={documentTypeOptions}
            />
          ))}
        </StyledGroup>
      )}
    </StyledContainer>
  );
};
