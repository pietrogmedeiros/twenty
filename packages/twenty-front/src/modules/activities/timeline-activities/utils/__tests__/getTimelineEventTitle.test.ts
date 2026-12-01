import { getTimelineEventTitle } from '@/activities/timeline-activities/utils/getTimelineEventTitle';
import { getVisibleTimelineDiffEntries } from '@/activities/timeline-activities/utils/getVisibleTimelineDiffEntries';

const title = (
  eventName: string,
  changedFieldNames: string[] = [],
  linkedObjectNameSingular: string | null = null,
) =>
  getTimelineEventTitle({
    eventName,
    linkedObjectNameSingular,
    changedFieldNames,
  });

describe('getTimelineEventTitle', () => {
  it('should call a stage change "Stage changed", even with other fields', () => {
    expect(title('negociacao.updated', ['status'])).toBe('Stage changed');
    expect(title('negociacao.updated', ['aceite', 'status'])).toBe(
      'Stage changed',
    );
  });

  it('should tell one changed field from several', () => {
    expect(title('negociacao.updated', ['aceite'])).toBe('Field changed');
    expect(title('negociacao.updated', ['aceite', 'valorOfertado'])).toBe(
      'Fields changed',
    );
  });

  it('should name creation, deletion and restoration of the record', () => {
    expect(title('negociacao.created')).toBe('Record created');
    expect(title('negociacao.deleted')).toBe('Record deleted');
    expect(title('negociacao.restored')).toBe('Record restored');
  });

  it('should name what happened to linked tasks and notes', () => {
    expect(title('linked-task.created', [], 'task')).toBe('Task created');
    expect(title('linked-note.updated', [], 'note')).toBe('Note updated');
  });

  it('should name other linked records', () => {
    expect(title('linked-message.linked', [], 'message')).toBe('Email linked');
    expect(title('x.linked', [], 'precatorio')).toBe('Linked record');
  });

  it('should name what happened to other linked records', () => {
    expect(title('linked-precatorio.created', [], 'precatorio')).toBe(
      'Linked record created',
    );
    expect(title('linked-precatorio.updated', [], 'precatorio')).toBe(
      'Linked record updated',
    );
    expect(title('linked-precatorio.deleted', [], 'precatorio')).toBe(
      'Linked record deleted',
    );
    expect(title('linked-precatorio.restored', [], 'precatorio')).toBe(
      'Linked record restored',
    );
  });

  // Eventos antigos não têm linkedObjectMetadataId: o objeto vem do nome.
  it('should read the linked object from legacy event names', () => {
    expect(title('linked-note.created')).toBe('Note created');
    expect(title('linked-task.updated')).toBe('Task updated');
    expect(title('linked-precatorio.deleted')).toBe('Linked record deleted');
  });
});

describe('getVisibleTimelineDiffEntries', () => {
  const change = { before: 'a', after: 'b' };

  it('should drop the system control fields', () => {
    const entries = getVisibleTimelineDiffEntries({
      updatedBy: change,
      updatedAt: change,
      aceite: change,
    });

    expect(entries.map(([key]) => key)).toEqual(['aceite']);
  });

  it('should drop the stage-entry stamp', () => {
    expect(
      getVisibleTimelineDiffEntries({
        status: change,
        entrouNaEtapaEm: change,
      }).map(([key]) => key),
    ).toEqual(['status']);
    expect(getVisibleTimelineDiffEntries({ entrouNaEtapaEm: change })).toEqual(
      [],
    );
  });

  it('should return nothing for an event without a diff', () => {
    expect(getVisibleTimelineDiffEntries(undefined)).toEqual([]);
  });
});
