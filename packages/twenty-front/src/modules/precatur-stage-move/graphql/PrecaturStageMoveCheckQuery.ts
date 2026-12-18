import { gql } from '@apollo/client';

export const PRECATUR_STAGE_MOVE_CHECK_QUERY = gql`
  query PrecaturStageMoveCheck(
    $objectNameSingular: String!
    $recordId: UUID!
    $stageFieldName: String!
    $stageValue: String!
  ) {
    precaturStageMoveCheck(
      objectNameSingular: $objectNameSingular
      recordId: $recordId
      stageFieldName: $stageFieldName
      stageValue: $stageValue
    )
  }
`;
